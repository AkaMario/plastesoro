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
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { currentPeriod, parse, period, previousPeriod, z } from '../common/zod.js';
import { BillingService } from './billing.service.js';
let BillingController = class BillingController {
    constructor(billing, access) {
        this.billing = billing;
        this.access = access;
    }
    run(body) {
        const b = parse(z.object({ period: period.optional() }), body);
        return this.billing.runMonthly(b.period ?? previousPeriod());
    }
    summary(id, q) {
        this.access.assertOrg(id);
        const b = parse(z.object({ period: period.optional() }), q);
        return this.billing.summary(id, b.period ?? currentPeriod());
    }
};
__decorate([
    Post('run-monthly'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Body()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "run", null);
__decorate([
    Get('organizations/:id/summary'),
    Roles('B2B_ADMIN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], BillingController.prototype, "summary", null);
BillingController = __decorate([
    Controller('billing'),
    __metadata("design:paramtypes", [BillingService,
        AccessService])
], BillingController);
export { BillingController };
//# sourceMappingURL=billing.controller.js.map