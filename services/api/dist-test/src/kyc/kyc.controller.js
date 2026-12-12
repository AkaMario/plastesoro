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
import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { KYC_DOCUMENT_TYPES, KYC_STATUSES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { parse, z } from '../common/zod.js';
import { KycService, normalizeDocument } from './kyc.service.js';
const submitSchema = z.object({
    documentType: z.enum(KYC_DOCUMENT_TYPES),
    documentNumber: z.string().min(5).max(30).refine((s) => /^[0-9A-Z]{5,20}$/.test(normalizeDocument(s)), 'número de documento inválido'),
    fullName: z.string().min(3).max(200),
    /** Ruta en el bucket privado (p. ej. "<auth uid>/cedula-frente.jpg"), subida con supabase-js. */
    storagePath: z.string().min(3).max(300).regex(/^[\w-]+\/[\w\-./]+$/).refine((s) => !s.includes('..'), 'ruta inválida').optional(),
});
let KycController = class KycController {
    constructor(kyc, access) {
        this.kyc = kyc;
        this.access = access;
    }
    async submit(id, body) {
        await this.access.assertUser(id);
        const b = parse(submitSchema, body);
        const u = this.access.user();
        // La foto debe estar en la carpeta del propio usuario de Supabase.
        if (u && b.storagePath && !this.access.unrestricted() && !b.storagePath.startsWith(`${u.authUserId}/`)) {
            throw new ForbiddenException('storagePath debe empezar por tu id de Supabase Auth');
        }
        return this.kyc.submit(id, b);
    }
    async forUser(id) {
        await this.access.assertUser(id);
        return this.kyc.forUser(id);
    }
    list(q) {
        return this.kyc.list(parse(z.object({ status: z.enum(KYC_STATUSES).optional() }), q).status);
    }
    review(id, body) {
        const b = parse(z.object({ approved: z.boolean(), reason: z.string().min(3).max(500).optional() }), body);
        return this.kyc.review(id, { ...b, reviewerId: this.access.actorUserId() });
    }
    documentUrl(id) {
        return this.kyc.documentUrl(id);
    }
};
__decorate([
    Post('users/:id/verifications'),
    Roles('CITIZEN', 'DRIVER'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], KycController.prototype, "submit", null);
__decorate([
    Get('users/:id/verifications'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], KycController.prototype, "forUser", null);
__decorate([
    Get('verifications'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], KycController.prototype, "list", null);
__decorate([
    Post('verifications/:id/review'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], KycController.prototype, "review", null);
__decorate([
    Get('verifications/:id/document-url'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], KycController.prototype, "documentUrl", null);
KycController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [KycService,
        AccessService])
], KycController);
export { KycController };
//# sourceMappingURL=kyc.controller.js.map