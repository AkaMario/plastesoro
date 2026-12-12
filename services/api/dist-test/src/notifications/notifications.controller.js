var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { AuditService } from '../common/audit.service.js';
import { NotificationsService } from '../common/notifications.service.js';
import { Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
let NotificationsController = class NotificationsController {
    constructor(notifications, access, audit) {
        this.notifications = notifications;
        this.access = access;
        this.audit = audit;
    }
    async list(id, q) {
        await this.access.assertUser(id);
        const f = parse(z.object({ unreadOnly: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(200).optional() }), q);
        return this.notifications.listForUser(id, { unreadOnly: f.unreadOnly === 'true', limit: f.limit });
    }
    async read(id) {
        const n = await this.notifications.get(id);
        await this.access.assertUser(n.user_id);
        return this.notifications.markRead(id);
    }
    alerts(q) {
        const f = parse(z.object({ open: z.enum(['true', 'false']).optional(), kind: z.string().max(40).optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
        return this.notifications.listAlerts({ open: f.open === undefined ? undefined : f.open === 'true', kind: f.kind, limit: f.limit, organizationId: this.access.orgScope() });
    }
    async resolve(id) {
        const a = await this.notifications.getAlert(id);
        if (!this.access.isRole('VALIDATOR_P2'))
            this.access.assertOrg(a.scope_org);
        const r = await this.notifications.resolveAlert(id, this.access.actorUserId());
        await this.audit.record(null, { action: 'alert.resolve', table: 'alerts', id, before: { resolved_at: a.resolved_at }, after: { resolved_at: r?.resolved_at } });
        return r;
    }
    actions(q) {
        const f = parse(z.object({ table: z.string().max(60).optional(), targetId: z.string().max(80).optional(), actorUserId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
        return this.audit.list(f);
    }
};
__decorate([
    Get('users/:id/notifications'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NotificationsController.prototype, "list", null);
__decorate([
    Post('notifications/:id/read'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NotificationsController.prototype, "read", null);
__decorate([
    Get('alerts'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "alerts", null);
__decorate([
    Post('alerts/:id/resolve'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NotificationsController.prototype, "resolve", null);
__decorate([
    Get('admin/actions'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NotificationsController.prototype, "actions", null);
NotificationsController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [NotificationsService,
        AccessService,
        AuditService])
], NotificationsController);
export { NotificationsController };
//# sourceMappingURL=notifications.controller.js.map