var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { AuditService } from '../common/audit.service.js';
import { AppConfig } from '../common/config.js';
import { documentHash, last4, normalizeDocument } from '../common/crypto.js';
import { DbService } from '../common/db.service.js';
import { NotificationsService } from '../common/notifications.service.js';
/** Columnas públicas: nunca se expone document_hash. */
const COLS = `id, user_id, document_type, document_last4, full_name, storage_path, status, rejection_reason, reviewed_by, reviewed_at, created_at`;
/**
 * Verificación de identidad (KYC). Ley 1581 de 2012: del documento solo se guarda
 * HMAC(KYC_HASH_SALT, tipo:número) y los últimos 4 caracteres. La foto va a un bucket privado.
 */
let KycService = class KycService {
    constructor(db, config, audit, notifications) {
        this.db = db;
        this.config = config;
        this.audit = audit;
        this.notifications = notifications;
    }
    hash(type, number) {
        return documentHash(this.config.kycHashSalt, type, number);
    }
    async submit(userId, b) {
        const user = await this.db.one(`select id from users where id = $1`, [userId]);
        if (!user)
            throw new NotFoundException('Usuario no encontrado');
        const approved = await this.db.one(`select 1 from verifications where user_id = $1 and status = 'APPROVED'`, [userId]);
        if (approved)
            throw new ConflictException('Tu identidad ya está verificada');
        const pending = await this.db.one(`select 1 from verifications where user_id = $1 and status = 'PENDING'`, [userId]);
        if (pending)
            throw new ConflictException('Ya tienes una verificación en revisión');
        return this.db.one(`insert into verifications (user_id, document_type, document_hash, document_last4, full_name, storage_path)
       values ($1, $2, $3, $4, $5, $6) returning ${COLS}`, [userId, b.documentType, this.hash(b.documentType, b.documentNumber), last4(b.documentNumber), b.fullName, b.storagePath ?? null]);
    }
    forUser(userId) {
        return this.db.query(`select ${COLS} from verifications where user_id = $1 order by created_at desc`, [userId]);
    }
    list(status) {
        return this.db.query(`select ${COLS} from verifications where ($1::text is null or status = $1) order by created_at limit 200`, [status ?? null]);
    }
    async get(id) {
        const v = await this.db.one(`select ${COLS} from verifications where id = $1`, [id]);
        if (!v)
            throw new NotFoundException('Verificación no encontrada');
        return v;
    }
    /** PENDING → APPROVED (marca users.verified) o REJECTED. Queda en admin_actions. */
    async review(id, b) {
        try {
            return await this.db.tx(async (c) => {
                const v = (await c.query(`select ${COLS} from verifications where id = $1 for update`, [id])).rows[0];
                if (!v)
                    throw new NotFoundException('Verificación no encontrada');
                if (v.status !== 'PENDING')
                    throw new ConflictException(`La verificación ya está ${v.status}`);
                const after = (await c.query(`update verifications set status = $2, rejection_reason = $3, reviewed_by = $4, reviewed_at = now() where id = $1 returning ${COLS}`, [id, b.approved ? 'APPROVED' : 'REJECTED', b.approved ? null : (b.reason ?? 'Sin motivo'), b.reviewerId])).rows[0];
                if (b.approved)
                    await c.query(`update users set verified = true where id = $1`, [v.user_id]);
                await this.audit.record(c, { action: 'kyc.review', table: 'verifications', id, before: { status: v.status }, after: { status: after.status, reason: after.rejection_reason } });
                await this.notifications.notify(c, v.user_id, b.approved
                    ? { kind: 'KYC_APPROVED', title: 'Identidad verificada', body: 'Ya puedes retirar tu saldo.', data: { verificationId: id } }
                    : { kind: 'KYC_REJECTED', title: 'Verificación rechazada', body: `No pudimos verificar tu identidad: ${after.rejection_reason}`, data: { verificationId: id } });
                return after;
            });
        }
        catch (err) {
            if (err?.code === '23505')
                throw new ConflictException('Ese documento ya verificó otra cuenta');
            throw err;
        }
    }
    /** ¿El documento coincide con la identidad aprobada del usuario? (titular del medio de pago). */
    async matchesApproved(userId, type, number) {
        const v = await this.db.one(`select 1 from verifications where user_id = $1 and status = 'APPROVED' and document_type = $2 and document_hash = $3`, [userId, type, this.hash(type, number)]);
        return !!v;
    }
    async isApproved(userId) {
        return !!(await this.db.one(`select 1 from verifications where user_id = $1 and status = 'APPROVED'`, [userId]));
    }
    /** URL temporal (60 s) de la foto del documento en el bucket privado. Solo para quien revisa. */
    async documentUrl(id) {
        const v = await this.get(id);
        if (!v.storage_path)
            throw new NotFoundException('La verificación no tiene foto');
        if (!this.config.supabaseUrl || !this.config.supabaseServiceRoleKey) {
            throw new ServiceUnavailableException('Falta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY para firmar URLs de Storage');
        }
        const path = v.storage_path.split('/').map(encodeURIComponent).join('/');
        const res = await fetch(`${this.config.supabaseUrl}/storage/v1/object/sign/${encodeURIComponent(this.config.kycBucket)}/${path}`, {
            method: 'POST',
            headers: { authorization: `Bearer ${this.config.supabaseServiceRoleKey}`, apikey: this.config.supabaseServiceRoleKey, 'content-type': 'application/json' },
            body: JSON.stringify({ expiresIn: 60 }),
        });
        if (!res.ok)
            throw new ServiceUnavailableException(`Storage respondió ${res.status}`);
        const j = (await res.json());
        const rel = j.signedURL ?? j.signedUrl;
        return { url: rel?.startsWith('http') ? rel : `${this.config.supabaseUrl}/storage/v1${rel}`, expiresInSeconds: 60 };
    }
};
KycService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        AppConfig,
        AuditService,
        NotificationsService])
], KycService);
export { KycService };
export { normalizeDocument };
//# sourceMappingURL=kyc.service.js.map