var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { LedgerModule } from '../ledger/ledger.module.js';
import { LotsController } from './lots.controller.js';
import { LotsService } from './lots.service.js';
let LotsModule = class LotsModule {
};
LotsModule = __decorate([
    Module({
        imports: [LedgerModule, IdentityModule, BillingModule],
        controllers: [LotsController],
        providers: [LotsService],
        exports: [LotsService],
    })
], LotsModule);
export { LotsModule };
//# sourceMappingURL=lots.module.js.map