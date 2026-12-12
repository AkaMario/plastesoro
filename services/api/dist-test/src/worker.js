import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppConfig } from './common/config.js';
import { QueueService } from './common/queue.service.js';
import { MqttIngestService } from './worker/mqtt-ingest.service.js';
import { WorkerModule } from './worker/worker.module.js';
// Worker: misma build que la API, sin HTTP. Procesa la cola (despachos, liquidaciones,
// corrida mensual) y la ingesta MQTT de las garitas.
const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();
app.get(AppConfig).checkSecrets((m) => new Logger('Worker').warn(m));
await app.get(QueueService).startWorker();
await app.get(MqttIngestService).start();
new Logger('Worker').log('Plastesoro Worker en marcha');
//# sourceMappingURL=worker.js.map