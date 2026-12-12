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
import { Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { PAYOUT_METHOD_TYPES, PAYOUT_STATUSES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { AppConfig } from '../common/config.js';
import { Public, Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { PayoutsService } from './payouts.service.js';
let PayoutsController = class PayoutsController {
    constructor(payouts, access, config) {
        this.payouts = payouts;
        this.access = access;
        this.config = config;
    }
    async addMethod(id, body) {
        await this.access.assertUser(id);
        const b = parse(z.object({
            type: z.enum(PAYOUT_METHOD_TYPES),
            holderName: z.string().min(3).max(200),
            destination: z.string().min(3).max(64),
            bankCode: z.string().min(1).max(64).optional(),
            accountType: z.enum(['AHORROS', 'CORRIENTE']).optional(),
            holderDocumentType: z.enum(['CC', 'CE', 'PPT', 'PASAPORTE', 'NIT']).optional(),
            holderDocument: z.string().min(5).max(30).optional(),
        }).refine((x) => x.type !== 'CUENTA_BANCARIA' || x.bankCode, 'bankCode es obligatorio para CUENTA_BANCARIA'), body);
        return this.payouts.addMethod(id, b);
    }
    async listMethods(id) {
        await this.access.assertUser(id);
        return this.payouts.listMethods(id);
    }
    async deactivate(id) {
        await this.access.assertUser((await this.payouts.method(id)).user_id);
        return this.payouts.deactivateMethod(id);
    }
    /** Solicita un retiro. Idempotente por idempotencyKey (o el encabezado Idempotency-Key). */
    async request(id, body, idemKey, res) {
        await this.access.assertUser(id);
        const b = parse(z.object({ amountCop: z.number().int().positive(), methodId: uuid, idempotencyKey: z.string().min(1).max(200).optional() }), body);
        const r = await this.payouts.request(id, { ...b, idempotencyKey: b.idempotencyKey ?? idemKey });
        if (r.replay)
            res.status(200);
        return r;
    }
    async listForUser(id) {
        await this.access.assertUser(id);
        return this.payouts.list({ userId: id });
    }
    list(q) {
        return this.payouts.list(parse(z.object({ status: z.enum(PAYOUT_STATUSES).optional(), userId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q));
    }
    async get(id) {
        const p = await this.payouts.get(id);
        await this.access.assertUser(p.user_id);
        return p;
    }
    async cancel(id) {
        await this.access.assertUser((await this.payouts.get(id)).user_id);
        return this.payouts.cancel(id);
    }
    retry(id) {
        return this.payouts.retry(id);
    }
    /** Pruebas del frontend: cierra un retiro SANDBOX como si llegara el webhook. Nunca en producción. */
    simulate(id, body) {
        if (this.config.production && this.config.authEnabled)
            throw new ForbiddenException('No disponible en producción');
        const b = parse(z.object({ outcome: z.enum(['PAID', 'FAILED']), reason: z.string().max(200).optional() }), body);
        return this.payouts.simulate(id, b.outcome, b.reason);
    }
    /** Webhook de la pasarela: público, autenticado por su firma. Responde 200 aunque sea repetido. */
    webhook(provider, req, body) {
        return this.payouts.webhook(parse(z.enum(['sandbox', 'wompi', 'SANDBOX', 'WOMPI']), provider), req.headers, req.rawBody, body);
    }
};
__decorate([
    Post('users/:id/payout-methods'),
    Roles('CITIZEN', 'DRIVER'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], PayoutsController.prototype, "addMethod", null);
__decorate([
    Get('users/:id/payout-methods'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PayoutsController.prototype, "listMethods", null);
__decorate([
    Delete('payout-methods/:id'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PayoutsController.prototype, "deactivate", null);
__decorate([
    Post('users/:id/payouts'),
    Roles('CITIZEN', 'DRIVER'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __param(2, Headers('idempotency-key')),
    __param(3, Res({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], PayoutsController.prototype, "request", null);
__decorate([
    Get('users/:id/payouts'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PayoutsController.prototype, "listForUser", null);
__decorate([
    Get('payouts'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], PayoutsController.prototype, "list", null);
__decorate([
    Get('payouts/:id'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PayoutsController.prototype, "get", null);
__decorate([
    Post('payouts/:id/cancel'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], PayoutsController.prototype, "cancel", null);
__decorate([
    Post('payouts/:id/retry'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], PayoutsController.prototype, "retry", null);
__decorate([
    Post('payouts/:id/sandbox/complete'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], PayoutsController.prototype, "simulate", null);
__decorate([
    Post('payouts/webhook/:provider'),
    Public(),
    HttpCode(200),
    __param(0, Param('provider')),
    __param(1, Req()),
    __param(2, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], PayoutsController.prototype, "webhook", null);
PayoutsController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [PayoutsService,
        AccessService,
        AppConfig])
], PayoutsController);
export { PayoutsController };
//# sourceMappingURL=payouts.controller.js.map