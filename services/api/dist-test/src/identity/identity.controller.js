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
import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ROLES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { AllowUnlinked, Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { IdentityService } from './identity.service.js';
const orgSchema = z.object({
    name: z.string().min(2).max(200),
    nit: z.string().max(40).optional(),
    pricePerKgCop: z.number().int().min(0).optional(),
    usesOwnFleet: z.boolean().optional(),
});
const userSchema = z.object({
    role: z.enum(ROLES),
    fullName: z.string().min(2).max(200),
    email: z.email().optional(),
    phone: z.string().max(40).optional(),
    organizationId: uuid.optional(),
    authUserId: uuid.optional(),
    trustScore: z.number().int().min(0).max(100).optional(),
    verified: z.boolean().optional(),
    available: z.boolean().optional(),
    lat: lat.optional(),
    lng: lng.optional(),
});
const PRIVILEGED = ['role', 'organizationId', 'trustScore', 'verified', 'authUserId'];
let IdentityController = class IdentityController {
    constructor(identity, access) {
        this.identity = identity;
        this.access = access;
    }
    // ───────────── Auth (Supabase) ─────────────
    async me() {
        const p = this.access.principal();
        if (p.kind !== 'user')
            return { authEnabled: false, linked: false, user: null };
        return {
            authEnabled: true,
            authUserId: p.authUserId,
            email: p.email,
            linked: !!p.userId,
            user: p.userId ? await this.identity.getUser(p.userId) : null,
        };
    }
    link(body) {
        const p = this.access.principal();
        if (p.kind !== 'user')
            throw new ForbiddenException('POST /auth/link requiere AUTH_ENABLED=true y un token de Supabase');
        const b = parse(z.object({ fullName: z.string().min(2).max(200).optional(), phone: z.string().max(40).optional() }), body ?? {});
        const meta = (p.claims.user_metadata ?? {});
        const fullName = b.fullName ?? (typeof meta.full_name === 'string' ? meta.full_name : typeof meta.name === 'string' ? meta.name : undefined);
        return this.identity.linkAuthUser({ authUserId: p.authUserId, email: p.email, fullName, phone: b.phone });
    }
    // ───────────── Organizaciones ─────────────
    createOrg(body) {
        return this.identity.createOrg(parse(orgSchema, body));
    }
    listOrgs() {
        return this.identity.listOrgs(this.access.orgScope());
    }
    getOrg(id) {
        if (!this.access.isRole('VALIDATOR_P2'))
            this.access.assertOrg(id);
        return this.identity.getOrg(id);
    }
    updateOrg(id, body) {
        this.access.assertOrg(id);
        const b = parse(orgSchema.partial(), body);
        // El precio por kg lo pacta la plataforma con el cliente: no lo cambia el propio cliente.
        if (b.pricePerKgCop !== undefined && !this.access.unrestricted())
            throw new ForbiddenException('Solo PLATFORM_ADMIN cambia el precio por kg');
        return this.identity.updateOrg(id, b);
    }
    // ───────────── Usuarios ─────────────
    createUser(body) {
        const b = parse(userSchema, body);
        if (!this.access.unrestricted()) {
            // Un B2B_ADMIN solo crea personal de su propia organización.
            if (!['DRIVER', 'FLEET_OPERATOR'].includes(b.role))
                throw new ForbiddenException('B2B_ADMIN solo crea DRIVER o FLEET_OPERATOR');
            if (b.trustScore !== undefined || b.verified !== undefined)
                throw new ForbiddenException('trustScore y verified solo los fija PLATFORM_ADMIN');
            b.organizationId = this.access.orgScope() ?? undefined;
        }
        return this.identity.createUser(b);
    }
    listUsers(q) {
        const f = parse(z.object({ role: z.enum(ROLES).optional(), organizationId: uuid.optional() }), q);
        const scope = this.access.orgScope();
        return this.identity.listUsers(scope ? { ...f, organizationId: scope } : f);
    }
    async getUser(id) {
        await this.access.assertUser(id, { orgStaff: true });
        return this.identity.getUser(id);
    }
    async updateUser(id, body) {
        const b = parse(userSchema.omit({ lat: true, lng: true, available: true }).partial(), body);
        await this.access.assertUser(id);
        // Rol, organización, trust, verificación y vínculo de auth: solo PLATFORM_ADMIN (y quedan en admin_actions).
        if (!this.access.unrestricted() && PRIVILEGED.some((k) => b[k] !== undefined)) {
            throw new ForbiddenException(`Solo PLATFORM_ADMIN cambia ${PRIVILEGED.join(', ')}`);
        }
        return this.identity.updateUser(id, b);
    }
    async location(id, body) {
        await this.access.assertUser(id);
        const b = parse(z.object({ lat, lng }), body);
        return this.identity.setLocation(id, b.lat, b.lng);
    }
    async availability(id, body) {
        await this.access.assertUser(id);
        return this.identity.setAvailability(id, parse(z.object({ available: z.boolean() }), body).available);
    }
    // ───────────── Trust score ─────────────
    async trustEvents(id, limit) {
        await this.access.assertUser(id);
        return this.identity.trustEvents(id, Math.min(500, Number(limit) || 100));
    }
    recomputeTrust(id) {
        return this.identity.recomputeTrust(id);
    }
};
__decorate([
    Get('auth/me'),
    AllowUnlinked(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "me", null);
__decorate([
    Post('auth/link'),
    AllowUnlinked(),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "link", null);
__decorate([
    Post('organizations'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "createOrg", null);
__decorate([
    Get('organizations'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "listOrgs", null);
__decorate([
    Get('organizations/:id'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "getOrg", null);
__decorate([
    Patch('organizations/:id'),
    Roles('B2B_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "updateOrg", null);
__decorate([
    Post('users'),
    Roles('B2B_ADMIN'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "createUser", null);
__decorate([
    Get('users'),
    Roles('B2B_ADMIN', 'FLEET_OPERATOR'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "listUsers", null);
__decorate([
    Get('users/:id'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "getUser", null);
__decorate([
    Patch('users/:id'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "updateUser", null);
__decorate([
    Patch('users/:id/location'),
    Roles('DRIVER', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "location", null);
__decorate([
    Patch('users/:id/availability'),
    Roles('DRIVER', 'FLEET_OPERATOR'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "availability", null);
__decorate([
    Get('users/:id/trust-events'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Query('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], IdentityController.prototype, "trustEvents", null);
__decorate([
    Post('users/:id/trust/recompute'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], IdentityController.prototype, "recomputeTrust", null);
IdentityController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [IdentityService,
        AccessService])
], IdentityController);
export { IdentityController };
//# sourceMappingURL=identity.controller.js.map