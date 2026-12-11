import { Module } from '@nestjs/common';
import { KycModule } from '../kyc/kyc.module.js';
import { LedgerModule } from '../ledger/ledger.module.js';
import { PayoutsController } from './payouts.controller.js';
import { PayoutsService } from './payouts.service.js';

@Module({ imports: [KycModule, LedgerModule], controllers: [PayoutsController], providers: [PayoutsService], exports: [PayoutsService] })
export class PayoutsModule {}
