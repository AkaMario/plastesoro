import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { LotsModule } from '../lots/lots.module.js';
import { NodesController } from './nodes.controller.js';
import { NodesService } from './nodes.service.js';

@Module({ imports: [BillingModule, LotsModule], controllers: [NodesController], providers: [NodesService], exports: [NodesService] })
export class NodesModule {}
