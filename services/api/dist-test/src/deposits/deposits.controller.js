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
import { Body, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { POLYMERS } from '@plastesoro/contracts';
import { Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { DepositsService } from './deposits.service.js';
export const depositSchema = z.object({
    idempotencyKey: z.string().min(8).max(200),
    nodeId: uuid,
    blockId: uuid.optional(),
    userId: uuid.optional(),
    accepted: z.boolean(),
    polymer: z.enum(POLYMERS).optional(),
    weightGrams: z.number().int().positive().max(50000).optional(),
    photoUrl: z.url().optional(),
    rejectionReason: z.string().max(200).optional(),
    capturedAt: z.iso.datetime({ offset: true }),
    signature: z.string().regex(/^[0-9a-f]{64}$/i).optional(),
});
let DepositsController = class DepositsController {
    constructor(deposits, access) {
        this.deposits = deposits;
        this.access = access;
    }
    /** Solo la caneca (HMAC por petición cuando AUTH_ENABLED=true). */
    async create(body, res) {
        const e = parse(depositSchema, body);
        const p = this.access.principal();
        if (p.kind === 'user' && !this.access.unrestricted())
            throw new ForbiddenException('Solo las canecas registran depósitos');
        await this.access.assertNode(e.nodeId);
        const r = await this.deposits.ingest(e);
        if (r.replay)
            res.status(200);
        return r;
    }
    /** CITIZEN: solo los suyos. B2B/flota: los de sus nodos. Punto 2 y admin: todos. */
    list(q) {
        const f = parse(z.object({ userId: uuid.optional(), nodeId: uuid.optional(), lotId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
        if (this.access.unrestricted() || this.access.isRole('VALIDATOR_P2'))
            return this.deposits.list(f);
        const scope = this.access.orgScope();
        if (scope)
            return this.deposits.list({ ...f, organizationId: scope });
        return this.deposits.list({ ...f, userId: this.access.actorUserId() ?? undefined, organizationId: null });
    }
    async get(id) {
        const d = await this.deposits.get(id);
        if (this.access.unrestricted() || this.access.isRole('VALIDATOR_P2'))
            return d;
        if (d.user_id && d.user_id === this.access.actorUserId())
            return d;
        await this.access.assertNode(d.node_id);
        return d;
    }
};
__decorate([
    Post(),
    HttpCode(201),
    Roles('SYSTEM_NODE'),
    __param(0, Body()),
    __param(1, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], DepositsController.prototype, "create", null);
__decorate([
    Get(),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DepositsController.prototype, "list", null);
__decorate([
    Get(':id'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], DepositsController.prototype, "get", null);
DepositsController = __decorate([
    Controller('deposits'),
    __metadata("design:paramtypes", [DepositsService,
        AccessService])
], DepositsController);
export { DepositsController };
//# sourceMappingURL=deposits.controller.js.map