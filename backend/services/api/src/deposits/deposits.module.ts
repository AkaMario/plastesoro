import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module.js';
import { LotsModule } from '../lots/lots.module.js';
import { ReceiptsModule } from '../receipts/receipts.module.js';
import { StreaksModule } from '../streaks/streaks.module.js';
import { DepositsController } from './deposits.controller.js';
import { DepositsService } from './deposits.service.js';

@Module({ imports: [LedgerModule, LotsModule, StreaksModule, ReceiptsModule], controllers: [DepositsController], providers: [DepositsService], exports: [DepositsService] })
export class DepositsModule {}
