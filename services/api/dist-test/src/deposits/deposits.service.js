var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, Injectable, NotFoundException, UnauthorizedException, UnprocessableEntityException } from '@nestjs/common';
import { ADVANCE_MIN_TRUST_SCORE, ADVANCE_RATIO, BLOCK_FILL_PICKUP_THRESHOLD, depositSigningPayload, } from '@plastesoro/contracts';
import { createHmac } from 'node:crypto';
import { AppConfig } from '../common/config.js';
import { DbService } from '../common/db.service.js';
import { NotificationsService } from '../common/notifications.service.js';
import { safeEqualHex, TokensService } from '../common/tokens.service.js';
import { LedgerService } from '../ledger/ledger.service.js';
import { LotsService } from '../lots/lots.service.js';
import { StreaksService } from '../streaks/streaks.service.js';
let DepositsService = class DepositsService {
    constructor(db, ledger, lots, tokens, config, streaks, notifications) {
        this.db = db;
        this.ledger = ledger;
        this.lots = lots;
        this.tokens = tokens;
        this.config = config;
        this.streaks = streaks;
        this.notifications = notifications;
    }
    /** Verifica la firma HMAC de la caneca. Devuelve true si venía firmada y es válida. */
    verifySignature(e, required) {
        if (!e.signature) {
            if (required)
                throw new UnauthorizedException('Depósito sin firma de la caneca');
            return false;
        }
        const expected = createHmac('sha256', this.tokens.nodeKey(e.nodeId)).update(depositSigningPayload(e)).digest('hex');
        if (!safeEqualHex(expected, e.signature))
            throw new UnauthorizedException('Firma HMAC del depósito inválida');
        return true;
    }
    /**
     * Registra un depósito de forma idempotente (idempotencyKey). Si fue aceptado: lo asigna al
     * lote abierto del primer bloque disponible en cascada, retiene su valor (HOLD), adelanta
     * parte si el usuario es de confianza (ADVANCE) y al 80 % sella el lote y encola el despacho.
     */
    async ingest(e, opts = {}) {
        const signed = this.verifySignature(e, opts.requireSignature ?? this.config.requireSignedDeposits);
        const existing = await this.db.one(`select * from deposits where idempotency_key = $1`, [e.idempotencyKey]);
        if (existing)
            return { replay: true, deposit: existing, lotSealed: false };
        const out = await this.db.tx(async (c) => {
            const n = await c.query(`select n.id, n.status, coalesce(z.multiplier, 1.0) as multiplier
           from nodes n left join zones z on z.id = n.zone_id where n.id = $1 for share of n`, [e.nodeId]);
            const node = n.rows[0];
            if (!node)
                throw new NotFoundException('Nodo no encontrado');
            if (node.status !== 'ACTIVE')
                throw new ConflictException('El nodo no está activo');
            let userId = e.userId ?? null;
            if (!userId) {
                const s = await c.query(`select user_id from node_sessions where node_id = $1 and closed_at is null and expires_at > now()
            order by opened_at desc limit 1`, [e.nodeId]);
                userId = s.rows[0]?.user_id ?? null;
            }
            const insert = async (row) => {
                const cols = Object.keys(row);
                const r = await c.query(`insert into deposits (${cols.join(', ')}) values (${cols.map((_, i) => `$${i + 1}`).join(', ')})
           on conflict (idempotency_key) do nothing returning *`, Object.values(row));
                return r.rows[0];
            };
            const base = {
                idempotency_key: e.idempotencyKey,
                node_id: e.nodeId,
                user_id: userId,
                accepted: e.accepted,
                polymer: e.polymer ?? null,
                weight_g: e.weightGrams ?? null,
                photo_url: e.photoUrl ?? null,
                rejection_reason: e.rejectionReason ?? null,
                signed,
                captured_at: e.capturedAt,
                zone_multiplier: node.multiplier,
            };
            if (!e.accepted) {
                const d = await insert(base);
                if (d) {
                    await c.query(`insert into node_events (node_id, block_id, type, payload) values ($1, null, 'GATE_REJECTED', $2)`, [e.nodeId, JSON.stringify({ depositId: d.id, reason: e.rejectionReason ?? null, userId })]);
                }
                return { deposit: d, sealedLotId: null, raced: !d };
            }
            if (!userId)
                throw new UnprocessableEntityException('Depósito aceptado sin usuario: escanee el QR para abrir sesión');
            if (!e.polymer || !e.weightGrams || e.weightGrams <= 0)
                throw new UnprocessableEntityException('Depósito aceptado sin polímero o peso');
            // Bloques del nodo bloqueados en orden: evita carreras al elegir bloque y sumar llenado.
            const blocks = (await c.query(`select * from node_blocks where node_id = $1 order by level for update`, [e.nodeId])).rows;
            let block;
            if (e.blockId) {
                block = blocks.find((b) => b.id === e.blockId);
                if (!block)
                    throw new UnprocessableEntityException('El bloque no pertenece al nodo');
                if (block.locked)
                    throw new ConflictException('El bloque está sellado');
            }
            else {
                const open = blocks.filter((b) => !b.locked);
                block = open.find((b) => !b.polymer || b.polymer === e.polymer) ?? open[0];
                if (!block)
                    throw new ConflictException('La garita está llena: todos los bloques están sellados');
            }
            const user = (await c.query(`select id, verified, trust_score from users where id = $1`, [userId])).rows[0];
            if (!user)
                throw new NotFoundException('Usuario no encontrado');
            const tariff = (await c.query(`select cop_per_kg from tariffs where beneficiary = 'USER' and polymer = $1`, [e.polymer])).rows[0];
            const copPerKg = Number(tariff?.cop_per_kg ?? 0);
            const value = Math.round((e.weightGrams / 1000) * copPerKg * Number(node.multiplier));
            const advance = user.verified && user.trust_score >= ADVANCE_MIN_TRUST_SCORE ? Math.round(value * ADVANCE_RATIO) : 0;
            const lot = await this.lots.openLotFor(c, block, e.polymer);
            const d = await insert({ ...base, block_id: block.id, lot_id: lot.id, tariff_cop_per_kg: copPerKg, value_cop: value, advance_cop: advance });
            if (!d)
                return { deposit: null, sealedLotId: null, raced: true };
            await this.ledger.hold(c, { id: d.id, userId, lotId: lot.id, value });
            if (advance > 0)
                await this.ledger.advance(c, { id: d.id, userId, lotId: lot.id, amount: advance });
            await c.query(`update lots set estimated_weight_g = estimated_weight_g + $2, polymer = coalesce(polymer, $3) where id = $1`, [lot.id, e.weightGrams, e.polymer]);
            const fill = Math.min(1, Number(block.fill_ratio) + e.weightGrams / Number(block.capacity_g));
            await c.query(`update node_blocks set fill_ratio = $2, updated_at = now() where id = $1`, [block.id, fill]);
            let sealedLotId = null;
            if (fill >= BLOCK_FILL_PICKUP_THRESHOLD) {
                await this.lots.seal(c, lot.id, null, null, 'FILL_80');
                sealedLotId = lot.id;
            }
            // La racha se actualiza en la misma transacción del depósito aceptado.
            const st = await this.streaks.recompute(c, userId);
            for (const days of st.newAchievements) {
                await this.notifications.notify(c, userId, {
                    kind: 'STREAK_MILESTONE',
                    title: `¡Racha de ${days} días!`,
                    body: `Reciclaste ${days} días seguidos. Sigue así.`,
                    data: { days },
                });
            }
            const streak = { currentDays: st.state.currentDays, longestDays: st.state.longestDays, freezesAvailable: st.state.freezesAvailable, newAchievements: st.newAchievements };
            return { deposit: d, sealedLotId, raced: false, streak };
        });
        if (out.raced) {
            const d = await this.db.one(`select * from deposits where idempotency_key = $1`, [e.idempotencyKey]);
            return { replay: true, deposit: d, lotSealed: false };
        }
        if (out.sealedLotId)
            await this.lots.afterSeal(out.sealedLotId);
        return { replay: false, deposit: out.deposit, lotSealed: !!out.sealedLotId, streak: out.streak };
    }
    async get(id) {
        const d = await this.db.one(`select * from deposits where id = $1`, [id]);
        if (!d)
            throw new NotFoundException('Depósito no encontrado');
        return d;
    }
    list(f) {
        return this.db.query(`select d.* from deposits d join nodes n on n.id = d.node_id
        where ($1::uuid is null or d.user_id = $1) and ($2::uuid is null or d.node_id = $2)
          and ($3::uuid is null or d.lot_id = $3) and ($5::uuid is null or n.organization_id = $5)
        order by d.captured_at desc limit $4`, [f.userId ?? null, f.nodeId ?? null, f.lotId ?? null, f.limit ?? 100, f.organizationId ?? null]);
    }
};
DepositsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        LedgerService,
        LotsService,
        TokensService,
        AppConfig,
        StreaksService,
        NotificationsService])
], DepositsService);
export { DepositsService };
//# sourceMappingURL=deposits.service.js.map