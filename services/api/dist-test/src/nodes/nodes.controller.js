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
import { NODE_EVENT_TYPES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { NodeAccess, Roles } from '../common/roles.js';
import { lat, lng, parse, polymer, uuid, z } from '../common/zod.js';
import { NodesService } from './nodes.service.js';
const createSchema = z.object({
    code: z.string().min(2).max(40),
    name: z.string().min(2).max(200),
    organizationId: uuid,
    lat,
    lng,
    zoneId: uuid.optional(),
    firmware: z.string().max(40).optional(),
    setupFeeCop: z.number().int().min(0).optional(),
    monthlyFeeCop: z.number().int().min(0).optional(),
    blocks: z
        .array(z.object({ level: z.number().int().min(1).max(4), polymer: polymer.nullable().optional(), capacityG: z.number().int().positive().optional() }))
        .min(3)
        .max(4)
        .optional(),
});
const telemetrySchema = z.object({
    batteryPct: z.number().min(0).max(100).optional(),
    reportedAt: z.iso.datetime({ offset: true }).optional(),
    blocks: z
        .array(z
        .object({ blockId: uuid.optional(), level: z.number().int().min(1).max(4).optional(), fillRatio: z.number().min(0).max(1), locked: z.boolean().optional() })
        .refine((b) => b.blockId || b.level, 'blockId o level'))
        .min(1)
        .max(8),
});
let NodesController = class NodesController {
    constructor(nodes, access) {
        this.nodes = nodes;
        this.access = access;
    }
    create(body) {
        const b = parse(createSchema, body);
        this.access.assertOrg(b.organizationId);
        return this.nodes.create(b);
    }
    /** Mapa de garitas: cualquier persona autenticada (sin datos sensibles). */
    list(q) {
        return this.nodes.list(parse(z.object({ organizationId: uuid.optional(), status: z.string().optional() }), q));
    }
    /** Se declara antes de :id para que no lo capture la ruta con parámetro. */
    claim(body) {
        const b = parse(z.object({ token: z.string().min(10), userId: uuid.optional() }), body);
        return this.nodes.claim({ token: b.token, userId: this.access.acting(b.userId) });
    }
    async closeMaintenance(id, body) {
        await this.access.assertNode(await this.nodes.maintenanceNode(id));
        const b = parse(z.object({ resolution: z.string().min(3).max(1000), reactivate: z.boolean().optional() }), body);
        return this.nodes.closeMaintenance(id, { ...b, actorUserId: this.access.actorUserId() });
    }
    get(id) {
        return this.nodes.get(id);
    }
    async activate(id) {
        await this.access.assertNode(id);
        return this.nodes.activate(id);
    }
    async status(id, body) {
        const b = parse(z.object({ status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']) }), body);
        await this.access.assertNode(id);
        return this.nodes.setStatus(id, b.status);
    }
    async events(id, q) {
        if (!this.access.isRole('VALIDATOR_P2'))
            await this.access.assertNode(id);
        const f = parse(z.object({ type: z.enum(NODE_EVENT_TYPES).optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
        return this.nodes.events(id, f);
    }
    async listMaintenance(id) {
        await this.access.assertNode(id);
        return this.nodes.maintenance(id);
    }
    async openMaintenance(id, body) {
        await this.access.assertNode(id);
        const b = parse(z.object({
            kind: z.enum(['PREVENTIVO', 'CORRECTIVO', 'BATERIA', 'SENSOR', 'LIMPIEZA', 'OTRO']),
            description: z.string().min(3).max(1000),
            setMaintenanceStatus: z.boolean().optional(),
        }), body);
        return this.nodes.openMaintenance(id, { ...b, actorUserId: this.access.actorUserId() });
    }
    async qr(id) {
        await this.access.assertNode(id);
        return this.nodes.qr(id);
    }
    async telemetry(id, body) {
        await this.access.assertNode(id);
        const b = parse(telemetrySchema, body);
        return this.nodes.ingestTelemetry(b.blocks.map((x) => ({ nodeId: id, blockId: x.blockId, level: x.level, fillRatio: x.fillRatio, locked: x.locked, batteryPct: b.batteryPct, reportedAt: b.reportedAt })));
    }
    async rearDoor(id, body) {
        await this.access.assertNode(id);
        return this.nodes.verifyRearDoor(id, parse(z.object({ token: z.string().min(10) }), body).token);
    }
};
__decorate([
    Post(),
    Roles('B2B_ADMIN'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NodesController.prototype, "create", null);
__decorate([
    Get(),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NodesController.prototype, "list", null);
__decorate([
    Post('qr/claim'),
    Roles('CITIZEN'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], NodesController.prototype, "claim", null);
__decorate([
    Post('maintenance/:maintenanceId/close'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Param('maintenanceId', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "closeMaintenance", null);
__decorate([
    Get(':id'),
    NodeAccess(),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NodesController.prototype, "get", null);
__decorate([
    Post(':id/activate'),
    Roles('B2B_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "activate", null);
__decorate([
    Post(':id/status'),
    Roles('B2B_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "status", null);
__decorate([
    Get(':id/events'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "events", null);
__decorate([
    Get(':id/maintenance'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "listMaintenance", null);
__decorate([
    Post(':id/maintenance'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "openMaintenance", null);
__decorate([
    Get(':id/qr'),
    Roles('SYSTEM_NODE'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "qr", null);
__decorate([
    Post(':id/telemetry'),
    Roles('SYSTEM_NODE'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "telemetry", null);
__decorate([
    Post(':id/rear-door/verify'),
    Roles('SYSTEM_NODE'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NodesController.prototype, "rearDoor", null);
NodesController = __decorate([
    Controller('nodes'),
    __metadata("design:paramtypes", [NodesService,
        AccessService])
], NodesController);
export { NodesController };
//# sourceMappingURL=nodes.controller.js.map