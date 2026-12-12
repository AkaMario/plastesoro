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
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { LedgerService } from './ledger.service.js';
let LedgerController = class LedgerController {
    constructor(ledger, access) {
        this.ledger = ledger;
        this.access = access;
    }
    verify() {
        return this.ledger.verify();
    }
    async wallet(id) {
        await this.access.assertUser(id);
        return this.ledger.wallet(id);
    }
    async history(id, limit) {
        await this.access.assertUser(id);
        return this.ledger.userLedger(id, Math.min(500, Number(limit) || 100));
    }
};
__decorate([
    Get('ledger/verify'),
    Roles('VALIDATOR_P2'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], LedgerController.prototype, "verify", null);
__decorate([
    Get('users/:id/wallet'),
    Roles('CITIZEN', 'DRIVER'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], LedgerController.prototype, "wallet", null);
__decorate([
    Get('users/:id/ledger'),
    Roles('CITIZEN', 'DRIVER'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Query('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], LedgerController.prototype, "history", null);
LedgerController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [LedgerService,
        AccessService])
], LedgerController);
export { LedgerController };
//# sourceMappingURL=ledger.controller.js.map