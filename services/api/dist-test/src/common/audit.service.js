var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable } from '@nestjs/common';
import { AccessService } from './access.service.js';
import { DbService } from './db.service.js';
/**
 * Bitácora append-only de acciones de configuración (admin_actions). El actor sale del
 * usuario autenticado; con auth apagada queda como 'auth-disabled'.
 */
let AuditService = class AuditService {
    constructor(db, access) {
        this.db = db;
        this.access = access;
    }
    async record(c, e) {
        await (c ?? this.db.pool).query(`insert into admin_actions (actor_user_id, actor_label, action, target_table, target_id, before, after)
       values ($1, $2, $3, $4, $5, $6, $7)`, [this.access.actorUserId(), this.access.actorLabel(), e.action, e.table, e.id ?? null,
            e.before === undefined ? null : JSON.stringify(e.before), e.after === undefined ? null : JSON.stringify(e.after)]);
    }
    list(f) {
        return this.db.query(`select * from admin_actions
        where ($1::text is null or target_table = $1) and ($2::text is null or target_id = $2)
          and ($3::uuid is null or actor_user_id = $3)
        order by id desc limit $4`, [f.table ?? null, f.targetId ?? null, f.actorUserId ?? null, f.limit ?? 100]);
    }
};
AuditService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        AccessService])
], AuditService);
export { AuditService };
//# sourceMappingURL=audit.service.js.map