var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException } from '@nestjs/common';
import { DbService } from './db.service.js';
/** Notificaciones para personas (bandeja de la app) y alertas operativas (consola). */
let NotificationsService = class NotificationsService {
    constructor(db) {
        this.db = db;
    }
    async notify(c, userIds, n) {
        const ids = [...new Set(Array.isArray(userIds) ? userIds : [userIds])].filter(Boolean);
        if (!ids.length)
            return;
        await (c ?? this.db.pool).query(`insert into notifications (user_id, kind, title, body, data)
       select u, $2, $3, $4, $5 from unnest($1::uuid[]) u`, [ids, n.kind, n.title, n.body, JSON.stringify(n.data ?? {})]);
    }
    async alert(c, a) {
        await (c ?? this.db.pool).query(`insert into alerts (kind, severity, node_id, lot_id, user_id, organization_id, message, payload, dedupe_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (dedupe_key) where resolved_at is null and dedupe_key is not null do nothing`, [a.kind, a.severity ?? 'WARN', a.nodeId ?? null, a.lotId ?? null, a.userId ?? null, a.organizationId ?? null,
            a.message, JSON.stringify(a.payload ?? {}), a.dedupeKey ?? null]);
    }
    listForUser(userId, f) {
        return this.db.query(`select * from notifications where user_id = $1 and (not $2 or read_at is null) order by created_at desc limit $3`, [userId, !!f.unreadOnly, f.limit ?? 50]);
    }
    async get(id) {
        const n = await this.db.one(`select * from notifications where id = $1`, [id]);
        if (!n)
            throw new NotFoundException('Notificación no encontrada');
        return n;
    }
    async markRead(id) {
        return this.db.one(`update notifications set read_at = coalesce(read_at, now()) where id = $1 returning *`, [id]);
    }
    listAlerts(f) {
        return this.db.query(`select a.* from alerts a left join nodes n on n.id = a.node_id
        where ($1::boolean is null or (a.resolved_at is null) = $1) and ($2::text is null or a.kind = $2)
          and ($3::uuid is null or a.organization_id = $3 or n.organization_id = $3)
        order by a.created_at desc limit $4`, [f.open ?? null, f.kind ?? null, f.organizationId ?? null, f.limit ?? 100]);
    }
    async getAlert(id) {
        const a = await this.db.one(`select a.*, coalesce(a.organization_id, n.organization_id) as scope_org from alerts a left join nodes n on n.id = a.node_id where a.id = $1`, [id]);
        if (!a)
            throw new NotFoundException('Alerta no encontrada');
        return a;
    }
    async resolveAlert(id, by) {
        return this.db.one(`update alerts set resolved_at = coalesce(resolved_at, now()), resolved_by = coalesce(resolved_by, $2) where id = $1 returning *`, [id, by]);
    }
};
NotificationsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService])
], NotificationsService);
export { NotificationsService };
//# sourceMappingURL=notifications.service.js.map