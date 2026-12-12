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
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { AuditService } from '../common/audit.service.js';
import { Public, Roles } from '../common/roles.js';
import { lat, lng, parse, z } from '../common/zod.js';
import { GeoService } from './geo.service.js';
let GeoController = class GeoController {
    constructor(geo, audit) {
        this.geo = geo;
        this.audit = audit;
    }
    async createZone(body) {
        const b = parse(z.object({
            name: z.string().min(2).max(120),
            kind: z.enum(['ESTABLECIMIENTO', 'PLAYA', 'CANO']),
            multiplier: z.number().positive().max(10).optional(),
            area: z.object({ type: z.enum(['Polygon', 'MultiPolygon']), coordinates: z.array(z.any()).min(1) }),
        }), body);
        const zone = await this.geo.createZone(b);
        await this.audit.record(null, { action: 'zone.create', table: 'zones', id: zone?.id, after: { name: b.name, kind: b.kind, multiplier: b.multiplier } });
        return zone;
    }
    zones() {
        return this.geo.zones();
    }
    nearby(q) {
        const b = parse(z.object({ lat, lng, radiusM: z.coerce.number().min(50).max(50000).default(2000), limit: z.coerce.number().int().min(1).max(100).default(20) }), q);
        return this.geo.nearby(b.lat, b.lng, b.radiusM, b.limit);
    }
    heatmap(q) {
        const b = parse(z.object({ cell: z.coerce.number().min(0.0005).max(1).default(0.005), days: z.coerce.number().int().min(1).max(365).default(30) }), q);
        return this.geo.heatmap(b.cell, b.days);
    }
    performance(q) {
        return this.geo.zonePerformance(parse(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }), q).days);
    }
    lowActivity(q) {
        const b = parse(z.object({ days: z.coerce.number().int().min(1).max(365).default(30), maxDeposits: z.coerce.number().int().min(1).default(5) }), q);
        return this.geo.lowActivity(b.days, b.maxDeposits);
    }
};
__decorate([
    Post('zones'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], GeoController.prototype, "createZone", null);
__decorate([
    Get('zones'),
    Public(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], GeoController.prototype, "zones", null);
__decorate([
    Get('nodes/nearby'),
    Public(),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], GeoController.prototype, "nearby", null);
__decorate([
    Get('heatmap'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], GeoController.prototype, "heatmap", null);
__decorate([
    Get('zones/performance'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], GeoController.prototype, "performance", null);
__decorate([
    Get('nodes/low-activity'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], GeoController.prototype, "lowActivity", null);
GeoController = __decorate([
    Controller('geo'),
    __metadata("design:paramtypes", [GeoService,
        AuditService])
], GeoController);
export { GeoController };
//# sourceMappingURL=geo.controller.js.map