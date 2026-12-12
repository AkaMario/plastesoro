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
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { LOT_STATES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { LotsService } from './lots.service.js';
/** Ruta de Storage (bucket privado) o URL de una foto de evidencia. */
const photoRef = z.string().min(3).max(500).regex(/^(https:\/\/|[\w-]+\/)[\w\-./:%?=&]+$/, 'ruta o URL de foto inválida').refine((s) => !s.includes('..'), 'ruta inválida');
let LotsController = class LotsController {
    constructor(lots, access) {
        this.lots = lots;
        this.access = access;
    }
    list(q) {
        const f = parse(z.object({ state: z.enum(LOT_STATES).optional(), nodeId: uuid.optional(), pickupOrderId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
        const driverId = this.access.isRole('DRIVER') ? this.access.actorUserId() : null;
        return this.lots.list({ ...f, organizationId: this.access.orgScope(), driverId });
    }
    async get(id) {
        await this.access.assertLot(id);
        return this.lots.get(id);
    }
    async history(id) {
        await this.access.assertLot(id);
        return this.lots.history(id);
    }
    async inspections(id) {
        await this.access.assertLot(id);
        await this.lots.get(id);
        return this.lots.inspections(id);
    }
    async lock(id, body) {
        const b = parse(z.object({ sealCode: z.string().min(4).max(80), actorUserId: uuid.optional() }), body);
        await this.access.assertLot(id);
        const actor = this.access.principal().kind === 'user' ? this.access.actorUserId() : (b.actorUserId ?? null);
        return this.lots.lock(id, b.sealCode, actor);
    }
    collect(id, body) {
        const b = parse(z.object({ driverId: uuid.optional(), sealCode: z.string().min(4).max(80), lat, lng }), body);
        return this.lots.collect(id, { ...b, driverId: this.access.acting(b.driverId, 'driverId') });
    }
    audit(id, body) {
        const b = parse(z.object({
            validatorId: uuid.optional(),
            approved: z.boolean(),
            netWeightG: z.number().int().min(0).optional(),
            purity: z.number().min(0).max(1).optional(),
            reason: z.string().max(500).optional(),
            offendingDepositIds: z.array(uuid).max(500).optional(),
            photoUrl: z.url().optional(),
            photos: z.array(photoRef).max(20).optional(),
        }), body);
        return this.lots.audit(id, { ...b, validatorId: this.access.acting(b.validatorId, 'validatorId') });
    }
    settle(id) {
        return this.lots.settle(id);
    }
    async dispute(id, body) {
        const b = parse(z.object({ reason: z.string().min(3).max(500), actorUserId: uuid.optional() }), body);
        await this.access.assertLot(id);
        const actor = this.access.principal().kind === 'user' ? this.access.actorUserId() : (b.actorUserId ?? null);
        return this.lots.dispute(id, { reason: b.reason, actorUserId: actor });
    }
};
__decorate([
    Get(),
    Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR', 'DRIVER'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LotsController.prototype, "list", null);
__decorate([
    Get(':id'),
    Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR', 'DRIVER'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LotsController.prototype, "get", null);
__decorate([
    Get(':id/history'),
    Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR', 'DRIVER'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LotsController.prototype, "history", null);
__decorate([
    Get(':id/inspections'),
    Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LotsController.prototype, "inspections", null);
__decorate([
    Post(':id/lock'),
    Roles('SYSTEM_NODE', 'FLEET_OPERATOR', 'B2B_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], LotsController.prototype, "lock", null);
__decorate([
    Post(':id/collect'),
    Roles('DRIVER', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], LotsController.prototype, "collect", null);
__decorate([
    Post(':id/audit'),
    Roles('VALIDATOR_P2'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], LotsController.prototype, "audit", null);
__decorate([
    Post(':id/settle'),
    Roles('VALIDATOR_P2'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], LotsController.prototype, "settle", null);
__decorate([
    Post(':id/dispute'),
    Roles('VALIDATOR_P2', 'B2B_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], LotsController.prototype, "dispute", null);
LotsController = __decorate([
    Controller('lots'),
    __metadata("design:paramtypes", [LotsService,
        AccessService])
], LotsController);
export { LotsController };
//# sourceMappingURL=lots.controller.js.map