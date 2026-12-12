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
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { LogisticsService } from './logistics.service.js';
let LogisticsController = class LogisticsController {
    constructor(logistics, access) {
        this.logistics = logistics;
        this.access = access;
    }
    /** Despacho manual. Sin lotId despacha todo lo pendiente: solo PLATFORM_ADMIN. */
    async dispatch(body) {
        const b = parse(z.object({ lotId: uuid.optional() }), body);
        if (b.lotId) {
            await this.access.assertLot(b.lotId);
            return this.logistics.dispatchLot(b.lotId);
        }
        this.access.requireAdmin();
        return this.logistics.dispatchPending();
    }
    list(q) {
        const f = parse(z.object({ status: z.enum(['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'DELIVERED', 'CANCELLED']).optional(), driverId: uuid.optional() }), q);
        const driverScope = this.access.isRole('DRIVER') ? this.access.actorUserId() : null;
        return this.logistics.listOrders({ ...f, driverScope, orgScope: this.access.orgScope() });
    }
    async get(id) {
        await this.access.assertOrder(id);
        return this.logistics.getOrder(id);
    }
    async accept(id, body) {
        const driverId = this.access.acting(parse(z.object({ driverId: uuid.optional() }), body).driverId, 'driverId');
        await this.access.assertOrder(id);
        return this.logistics.accept(id, driverId);
    }
    rearDoor(id, body) {
        const b = parse(z.object({ driverId: uuid.optional(), nodeId: uuid, lat, lng }), body);
        return this.logistics.rearDoorToken(id, { ...b, driverId: this.access.acting(b.driverId, 'driverId') });
    }
    deliver(id, body) {
        return this.logistics.deliver(id, this.access.acting(parse(z.object({ driverId: uuid.optional() }), body ?? {}).driverId, 'driverId'));
    }
    async cancel(id) {
        await this.access.assertOrder(id);
        return this.logistics.cancel(id);
    }
    createVehicle(body) {
        const b = parse(z.object({
            organizationId: uuid,
            plate: z.string().min(3).max(12),
            kind: z.enum(['MOTOCARRO', 'FURGON', 'CAMION', 'LANCHA', 'BICICLETA']).optional(),
            capacityKg: z.number().int().positive().optional(),
            driverUserId: uuid.optional(),
        }), body);
        this.access.assertOrg(b.organizationId);
        return this.logistics.createVehicle(b);
    }
    listVehicles(q) {
        return this.logistics.listVehicles(this.access.orgScope() ?? parse(z.object({ organizationId: uuid.optional() }), q).organizationId);
    }
    async updateVehicle(id, body) {
        this.access.assertOrg((await this.logistics.vehicle(id)).organization_id);
        const b = parse(z.object({ active: z.boolean().optional(), driverUserId: uuid.nullable().optional(), capacityKg: z.number().int().positive().optional() }), body);
        return this.logistics.updateVehicle(id, b);
    }
};
__decorate([
    Post('logistics/dispatch'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], LogisticsController.prototype, "dispatch", null);
__decorate([
    Get('pickup-orders'),
    Roles('DRIVER', 'FLEET_OPERATOR', 'B2B_ADMIN'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LogisticsController.prototype, "list", null);
__decorate([
    Get('pickup-orders/:id'),
    Roles('DRIVER', 'FLEET_OPERATOR', 'B2B_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LogisticsController.prototype, "get", null);
__decorate([
    Post('pickup-orders/:id/accept'),
    Roles('DRIVER', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], LogisticsController.prototype, "accept", null);
__decorate([
    Post('pickup-orders/:id/rear-door-token'),
    Roles('DRIVER', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], LogisticsController.prototype, "rearDoor", null);
__decorate([
    Post('pickup-orders/:id/deliver'),
    Roles('DRIVER', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], LogisticsController.prototype, "deliver", null);
__decorate([
    Post('pickup-orders/:id/cancel'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LogisticsController.prototype, "cancel", null);
__decorate([
    Post('fleet-vehicles'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LogisticsController.prototype, "createVehicle", null);
__decorate([
    Get('fleet-vehicles'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], LogisticsController.prototype, "listVehicles", null);
__decorate([
    Patch('fleet-vehicles/:id'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], LogisticsController.prototype, "updateVehicle", null);
LogisticsController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [LogisticsService,
        AccessService])
], LogisticsController);
export { LogisticsController };
//# sourceMappingURL=logistics.controller.js.map