import { Module } from '@nestjs/common';
import { AppModule } from '../app.module.js';
import { DepositsModule } from '../deposits/deposits.module.js';
import { NodesModule } from '../nodes/nodes.module.js';
import { MqttIngestService } from './mqtt-ingest.service.js';

@Module({ imports: [AppModule, NodesModule, DepositsModule], providers: [MqttIngestService] })
export class WorkerModule {}
