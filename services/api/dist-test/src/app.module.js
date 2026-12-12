var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { BillingModule } from './billing/billing.module.js';
import { ContextInterceptor } from './common/context.interceptor.js';
import { ErrorsFilter } from './common/errors.filter.js';
import { IdempotencyInterceptor } from './common/idempotency.interceptor.js';
import { RolesGuard } from './common/roles.js';
import { SharedModule } from './common/shared.module.js';
import { ComplianceModule } from './compliance/compliance.module.js';
import { DepositsModule } from './deposits/deposits.module.js';
import { GeoModule } from './geo/geo.module.js';
import { HealthController } from './health/health.controller.js';
import { IdentityModule } from './identity/identity.module.js';
import { KycModule } from './kyc/kyc.module.js';
import { LedgerModule } from './ledger/ledger.module.js';
import { LogisticsModule } from './logistics/logistics.module.js';
import { LotsModule } from './lots/lots.module.js';
import { NodesModule } from './nodes/nodes.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { PayoutsModule } from './payouts/payouts.module.js';
import { StreaksModule } from './streaks/streaks.module.js';
let AppModule = class AppModule {
};
AppModule = __decorate([
    Module({
        imports: [
            SharedModule,
            IdentityModule,
            LedgerModule,
            BillingModule,
            LotsModule,
            NodesModule,
            DepositsModule,
            LogisticsModule,
            ComplianceModule,
            GeoModule,
            StreaksModule,
            KycModule,
            PayoutsModule,
            NotificationsModule,
        ],
        controllers: [HealthController],
        providers: [
            { provide: APP_GUARD, useClass: RolesGuard },
            { provide: APP_INTERCEPTOR, useClass: ContextInterceptor },
            { provide: APP_INTERCEPTOR, useClass: IdempotencyInterceptor },
            { provide: APP_FILTER, useClass: ErrorsFilter },
        ],
    })
], AppModule);
export { AppModule };
//# sourceMappingURL=app.module.js.map