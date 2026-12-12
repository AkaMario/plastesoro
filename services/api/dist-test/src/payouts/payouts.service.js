var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnauthorizedException, UnprocessableEntityException, } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../common/audit.service.js';
import { AppConfig } from '../common/config.js';
import { decryptField, encryptField, normalizeDocument } from '../common/crypto.js';
import { DbService } from '../common/db.service.js';
import { NotificationsService } from '../common/notifications.service.js';
import { QueueService } from '../common/queue.service.js';
import { KycService } from '../kyc/kyc.service.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { SandboxPayoutProvider, WebhookSignatureError, WompiPayoutProvider, } from './providers.js';
const METHOD_COLS = `id, user_id, type, holder_name, bank_code, account_type, destination_last4, active, created_at,
  '••••' || destination_last4 as destination_masked`;
/** Construye los proveedores desde el entorno. Falla al arrancar si se pide dinero real sin el interruptor. */
export function buildProviders(config) {
    const m = new Map();
    m.set('SANDBOX', new SandboxPayoutProvider({ webhookSecret: config.sandboxWebhookSecret, autoComplete: config.sandboxAutoComplete }));
    if (config.payoutProvider === 'WOMPI') {
        m.set('WOMPI', new WompiPayoutProvider({
            env: process.env.WOMPI_PAYOUTS_ENV || 'sandbox',
            baseUrl: process.env.WOMPI_PAYOUTS_BASE_URL || undefined,
            apiKey: process.env.WOMPI_PAYOUTS_API_KEY,
            principalUserId: process.env.WOMPI_PAYOUTS_PRINCIPAL_USER_ID,
            accountId: process.env.WOMPI_PAYOUTS_ACCOUNT_ID,
            eventsSecret: process.env.WOMPI_PAYOUTS_EVENTS_SECRET,
            bankIdNequi: process.env.WOMPI_PAYOUTS_BANK_ID_NEQUI,
            bankIdDaviplata: process.env.WOMPI_PAYOUTS_BANK_ID_DAVIPLATA,
            sandboxStatus: process.env.WOMPI_PAYOUTS_SANDBOX_STATUS,
            liveEnabled: config.payoutsLiveEnabled,
            production: config.production,
        }));
    }
    else if (config.payoutProvider !== 'SANDBOX') {
        throw new Error(`PAYOUT_PROVIDER desconocido: ${config.payoutProvider} (usa SANDBOX o WOMPI)`);
    }
    return m;
}
/**
 * Retiros reales a Nequi, Daviplata, cuenta bancaria o llave Bre-B.
 * Ledger: al solicitar, usuario → PAGOS_EN_TRANSITO; al pagarse, tránsito → PAGOS_SALIENTES;
 * si falla o se cancela, tránsito → las mismas cuentas del usuario. Exige KYC aprobado.
 */
let PayoutsService = class PayoutsService {
    constructor(db, ledger, kyc, config, queue, notifications, audit) {
        this.db = db;
        this.ledger = ledger;
        this.kyc = kyc;
        this.config = config;
        this.queue = queue;
        this.notifications = notifications;
        this.audit = audit;
        this.log = new Logger('Retiros');
        this.providers = buildProviders(config);
        queue.register('payout-submit', (d) => this.submit(d.payoutId));
    }
    onModuleInit() {
        const p = this.provider();
        this.log.log(`Proveedor de retiros: ${p.name}${p.live ? ' (DINERO REAL)' : ' (simulado)'}`);
    }
    provider(name = this.config.payoutProvider) {
        const p = this.providers.get(name);
        if (!p)
            throw new UnprocessableEntityException(`Proveedor de retiros ${name} no configurado`);
        return p;
    }
    // ───────────── Medios de pago ─────────────
    async addMethod(userId, b) {
        const dest = b.type === 'BRE_B' ? b.destination.trim() : b.destination.replace(/\D/g, '');
        if ((b.type === 'NEQUI' || b.type === 'DAVIPLATA') && !/^3\d{9}$/.test(dest))
            throw new UnprocessableEntityException('Celular colombiano inválido (10 dígitos, empieza por 3)');
        if (b.type === 'CUENTA_BANCARIA' && !/^\d{6,20}$/.test(dest))
            throw new UnprocessableEntityException('Número de cuenta inválido (6 a 20 dígitos)');
        if (b.type === 'BRE_B' && !/^[@\w.+-]{3,64}$/.test(dest))
            throw new UnprocessableEntityException('Llave Bre-B inválida');
        if (b.type !== 'BRE_B' && !b.holderDocument)
            throw new UnprocessableEntityException('holderDocument es obligatorio para Nequi, Daviplata y cuentas bancarias');
        if (!(await this.kyc.isApproved(userId)))
            throw new ForbiddenException('Verifica tu identidad (KYC) antes de registrar un medio de pago');
        if (b.holderDocument) {
            const type = b.holderDocumentType ?? 'CC';
            // El titular de la cuenta debe ser la misma persona verificada: evita desvíos a cuentas ajenas.
            if (!(await this.kyc.matchesApproved(userId, type, b.holderDocument))) {
                throw new UnprocessableEntityException('El documento del titular no coincide con tu identidad verificada');
            }
        }
        const holderDoc = b.holderDocument ? encryptField(this.config.payoutDataKey, JSON.stringify({ type: b.holderDocumentType ?? 'CC', number: normalizeDocument(b.holderDocument) })) : null;
        return this.db.tx(async (c) => {
            const r = (await c.query(`insert into payout_methods (user_id, type, holder_name, bank_code, account_type, destination_encrypted, destination_last4, holder_document_encrypted)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${METHOD_COLS}`, [userId, b.type, b.holderName, b.bankCode ?? null, b.type === 'CUENTA_BANCARIA' ? (b.accountType ?? 'AHORROS') : null,
                encryptField(this.config.payoutDataKey, dest), dest.slice(-4), holderDoc])).rows[0];
            await this.audit.record(c, { action: 'payout_method.create', table: 'payout_methods', id: r.id, after: { type: r.type, last4: r.destination_last4 } });
            return r;
        });
    }
    listMethods(userId) {
        return this.db.query(`select ${METHOD_COLS} from payout_methods where user_id = $1 and active order by created_at desc`, [userId]);
    }
    async method(id) {
        const m = await this.db.one(`select ${METHOD_COLS} from payout_methods where id = $1`, [id]);
        if (!m)
            throw new NotFoundException('Medio de pago no encontrado');
        return m;
    }
    async deactivateMethod(id) {
        const r = await this.db.one(`update payout_methods set active = false where id = $1 returning ${METHOD_COLS}`, [id]);
        if (!r)
            throw new NotFoundException('Medio de pago no encontrado');
        await this.audit.record(null, { action: 'payout_method.deactivate', table: 'payout_methods', id });
        return r;
    }
    // ───────────── Solicitud ─────────────
    async request(userId, b) {
        if (b.amountCop < this.config.payoutMinCop) {
            throw new UnprocessableEntityException({ message: `El retiro mínimo es ${this.config.payoutMinCop} COP`, minimumCop: this.config.payoutMinCop });
        }
        const idem = `${userId}:${b.idempotencyKey ?? randomUUID()}`;
        const prev = await this.db.one(`select * from payout_requests where idempotency_key = $1`, [idem]);
        if (prev)
            return { replay: true, payout: prev };
        if (!(await this.kyc.isApproved(userId)))
            throw new ForbiddenException('Verifica tu identidad (KYC) antes de retirar');
        const provider = this.provider();
        const payout = await this.db.tx(async (c) => {
            const m = (await c.query(`select id, active from payout_methods where id = $1 and user_id = $2`, [b.methodId, userId])).rows[0];
            if (!m || !m.active)
                throw new UnprocessableEntityException('Medio de pago inexistente o inactivo');
            const id = randomUUID();
            const tx = await this.ledger.payoutRequest(c, { payoutId: id, userId, amount: b.amountCop });
            return (await c.query(`insert into payout_requests (id, user_id, method_id, amount_cop, from_advance_cop, from_available_cop, provider, idempotency_key, request_tx_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning *`, [id, userId, b.methodId, b.amountCop, tx.fromAdvance, tx.fromAvailable, provider.name, idem, tx.transactionId])).rows[0];
        });
        await this.enqueue(payout.id);
        return { replay: false, payout: await this.get(payout.id) };
    }
    async enqueue(payoutId) {
        try {
            await this.queue.enqueue('payout-submit', { payoutId }, { jobId: `payout-${payoutId}-${Date.now()}` });
        }
        catch (err) {
            this.log.error(`Retiro ${payoutId} quedó REQUESTED: ${err.message}`);
        }
    }
    // ───────────── Envío al proveedor (cola con reintentos) ─────────────
    /**
     * Envía el retiro. REQUESTED pasa a PROCESSING antes de llamar al proveedor; si la llamada
     * falla por red, BullMQ reintenta y el proveedor deduplica por idempotency-key (= payoutId).
     */
    async submit(payoutId) {
        const claimed = await this.db.tx(async (c) => {
            const p = (await c.query(`select * from payout_requests where id = $1 for update`, [payoutId])).rows[0];
            if (!p)
                throw new NotFoundException('Retiro no encontrado');
            if (!(p.status === 'REQUESTED' || (p.status === 'PROCESSING' && !p.provider_reference)))
                return null;
            await c.query(`update payout_requests set status = 'PROCESSING', attempts = attempts + 1, submitted_at = coalesce(submitted_at, now()) where id = $1`, [payoutId]);
            const m = (await c.query(`select * from payout_methods where id = $1`, [p.method_id])).rows[0];
            const u = (await c.query(`select email from users where id = $1`, [p.user_id])).rows[0];
            return { p, m, email: u?.email ?? null };
        });
        if (!claimed)
            return this.get(payoutId);
        const { p, m, email } = claimed;
        const holder = m.holder_document_encrypted ? JSON.parse(decryptField(this.config.payoutDataKey, m.holder_document_encrypted)) : null;
        let r;
        try {
            r = await this.provider(p.provider).submit({
                payoutId: p.id,
                amountCop: Number(p.amount_cop),
                email,
                method: {
                    type: m.type, holderName: m.holder_name, destination: decryptField(this.config.payoutDataKey, m.destination_encrypted),
                    bankCode: m.bank_code, accountType: m.account_type, holderDocument: holder?.number ?? null, holderDocumentType: holder?.type ?? null,
                },
            });
        }
        catch (err) {
            await this.db.query(`update payout_requests set failure_reason = $2 where id = $1`, [payoutId, `Reintentando: ${String(err.message).slice(0, 200)}`]);
            if (this.queue.inline)
                return this.get(payoutId); // sin Redis no hay reintento automático: POST /payouts/:id/retry
            throw err;
        }
        await this.db.query(`update payout_requests set provider_reference = $2 where id = $1 and provider_reference is null`, [payoutId, r.providerReference]);
        if (r.outcome !== 'PROCESSING')
            await this.finish(payoutId, r.outcome, r.failureReason);
        return this.get(payoutId);
    }
    /** Cierra el retiro (idempotente): PAID asienta la salida; FAILED la reversa al usuario. */
    async finish(payoutId, outcome, reason, c) {
        const run = async (q) => {
            const p = (await q.query(`select * from payout_requests where id = $1 for update`, [payoutId])).rows[0];
            if (!p)
                throw new NotFoundException('Retiro no encontrado');
            if (['PAID', 'FAILED', 'CANCELLED'].includes(p.status))
                return { changed: false, status: p.status };
            if (outcome === 'PAID') {
                const t = await this.ledger.payoutSettled(q, { payoutId, amount: Number(p.amount_cop) });
                await q.query(`update payout_requests set status = 'PAID', settle_tx_id = $2, failure_reason = null, finished_at = now() where id = $1`, [payoutId, t?.id ?? null]);
                await this.notifications.notify(q, p.user_id, {
                    kind: 'PAYOUT_PAID', title: 'Retiro enviado', body: `Tu retiro de ${Number(p.amount_cop).toLocaleString('es-CO')} COP fue pagado.`, data: { payoutId },
                });
            }
            else {
                const t = await this.ledger.payoutReversal(q, { payoutId, userId: p.user_id, fromAdvance: Number(p.from_advance_cop), fromAvailable: Number(p.from_available_cop) });
                await q.query(`update payout_requests set status = 'FAILED', settle_tx_id = $2, failure_reason = $3, finished_at = now() where id = $1`, [payoutId, t?.id ?? null, reason ?? 'Pago rechazado']);
                await this.notifications.notify(q, p.user_id, {
                    kind: 'PAYOUT_FAILED', title: 'Retiro no realizado', body: 'El pago falló y el saldo volvió a tu billetera.', data: { payoutId, reason },
                });
                await this.notifications.alert(q, {
                    kind: 'PAYOUT_FAILED', userId: p.user_id, message: `Retiro ${payoutId} falló: ${reason ?? 'sin motivo'}`, dedupeKey: `PAYOUT_FAILED:${payoutId}`,
                });
            }
            return { changed: true, status: outcome };
        };
        return c ? run(c) : this.db.tx(run);
    }
    async cancel(payoutId) {
        await this.db.tx(async (c) => {
            const p = (await c.query(`select * from payout_requests where id = $1 for update`, [payoutId])).rows[0];
            if (!p)
                throw new NotFoundException('Retiro no encontrado');
            if (p.status !== 'REQUESTED')
                throw new ConflictException(`El retiro está ${p.status}: ya no se puede cancelar`);
            const t = await this.ledger.payoutReversal(c, { payoutId, userId: p.user_id, fromAdvance: Number(p.from_advance_cop), fromAvailable: Number(p.from_available_cop) });
            await c.query(`update payout_requests set status = 'CANCELLED', settle_tx_id = $2, finished_at = now() where id = $1`, [payoutId, t?.id ?? null]);
            await this.audit.record(c, { action: 'payout.cancel', table: 'payout_requests', id: payoutId });
        });
        return this.get(payoutId);
    }
    async retry(payoutId) {
        const p = await this.get(payoutId);
        if (!(p.status === 'REQUESTED' || (p.status === 'PROCESSING' && !p.provider_reference))) {
            throw new ConflictException(`El retiro está ${p.status}${p.provider_reference ? ' y ya lo tiene el proveedor' : ''}`);
        }
        await this.audit.record(null, { action: 'payout.retry', table: 'payout_requests', id: payoutId });
        await this.enqueue(payoutId);
        return this.get(payoutId);
    }
    // ───────────── Webhooks ─────────────
    /** Verifica firma, deduplica (payout_webhook_events) y aplica los cambios en una transacción. */
    async webhook(providerName, headers, rawBody, body) {
        const provider = this.providers.get(providerName.toUpperCase());
        if (!provider)
            throw new NotFoundException('Proveedor desconocido');
        let parsed;
        try {
            parsed = provider.parseWebhook(headers, rawBody ?? Buffer.from(JSON.stringify(body ?? {})), body);
        }
        catch (err) {
            if (err instanceof WebhookSignatureError)
                throw new UnauthorizedException(err.message);
            throw err;
        }
        return this.db.tx(async (c) => {
            const ins = await c.query(`insert into payout_webhook_events (provider, dedupe_key, payload) values ($1, $2, $3) on conflict do nothing returning id`, [provider.name, parsed.dedupeKey, JSON.stringify(body ?? {})]);
            if (!ins.rowCount)
                return { ok: true, duplicate: true, applied: 0 };
            let applied = 0;
            for (const u of parsed.updates) {
                const p = (await c.query(`select id from payout_requests where provider = $1 and (id::text = $2 or provider_reference = $2)`, [provider.name, u.reference])).rows[0];
                if (!p)
                    continue;
                const r = await this.finish(p.id, u.outcome, u.failureReason, c);
                if (r.changed)
                    applied++;
            }
            return { ok: true, duplicate: false, applied };
        });
    }
    /** Solo SANDBOX y fuera de producción: emite el webhook firmado como lo haría la pasarela. */
    async simulate(payoutId, outcome, reason) {
        const p = await this.get(payoutId);
        if (p.provider !== 'SANDBOX')
            throw new ConflictException('Solo para retiros del proveedor SANDBOX');
        const sandbox = this.providers.get('SANDBOX');
        const body = { eventId: randomUUID(), reference: p.id, status: outcome, reason };
        const raw = Buffer.from(JSON.stringify(body));
        return this.webhook('SANDBOX', { 'x-sandbox-signature': sandbox.sign(raw) }, raw, body);
    }
    // ───────────── Lecturas ─────────────
    async get(id) {
        const p = await this.db.one(`select p.*, m.type as method_type, '••••' || m.destination_last4 as destination_masked
         from payout_requests p join payout_methods m on m.id = p.method_id where p.id = $1`, [id]);
        if (!p)
            throw new NotFoundException('Retiro no encontrado');
        return p;
    }
    list(f) {
        return this.db.query(`select p.*, m.type as method_type, '••••' || m.destination_last4 as destination_masked
         from payout_requests p join payout_methods m on m.id = p.method_id
        where ($1::uuid is null or p.user_id = $1) and ($2::text is null or p.status = $2)
        order by p.created_at desc limit $3`, [f.userId ?? null, f.status ?? null, f.limit ?? 100]);
    }
};
PayoutsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        LedgerService,
        KycService,
        AppConfig,
        QueueService,
        NotificationsService,
        AuditService])
], PayoutsService);
export { PayoutsService };
//# sourceMappingURL=payouts.service.js.map