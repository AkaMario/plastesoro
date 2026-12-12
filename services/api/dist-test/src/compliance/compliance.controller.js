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
import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Public, Roles } from '../common/roles.js';
import { parse, period, uuid, z } from '../common/zod.js';
import { ComplianceService } from './compliance.service.js';
let ComplianceController = class ComplianceController {
    constructor(compliance, access) {
        this.compliance = compliance;
        this.access = access;
    }
    issue(body) {
        const b = parse(z.object({ organizationId: uuid, period }), body);
        this.access.assertOrg(b.organizationId);
        return this.compliance.issue(b.organizationId, b.period);
    }
    list(q) {
        return this.compliance.list(this.access.orgScope() ?? parse(z.object({ organizationId: uuid.optional() }), q).organizationId);
    }
    /** Público: cualquiera con el código puede verificar el certificado. */
    verify(code) {
        return this.compliance.verify(parse(z.string().regex(/^REP-\d{6}-[0-9A-F]{8}$/), code));
    }
};
__decorate([
    Post(),
    Roles('B2B_ADMIN'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ComplianceController.prototype, "issue", null);
__decorate([
    Get(),
    Roles('B2B_ADMIN'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ComplianceController.prototype, "list", null);
__decorate([
    Get('verify/:code'),
    Public(),
    __param(0, Param('code')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ComplianceController.prototype, "verify", null);
ComplianceController = __decorate([
    Controller('compliance/certificates'),
    __metadata("design:paramtypes", [ComplianceService,
        AccessService])
], ComplianceController);
export { ComplianceController };
//# sourceMappingURL=compliance.controller.js.map