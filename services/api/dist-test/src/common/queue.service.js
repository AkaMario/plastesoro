var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, Logger } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { AppConfig } from './config.js';
export const QUEUE_NAME = 'plastesoro';
/**
 * Cola de trabajos. Con REDIS_URL usa BullMQ (la API encola, el Worker procesa).
 * Sin REDIS_URL corre el trabajo en línea, para desarrollo y pruebas sin Redis.
 */
let QueueService = class QueueService {
    constructor(config) {
        this.config = config;
        this.log = new Logger('Cola');
        this.handlers = new Map();
        if (config.redisUrl) {
            this.queue = new Queue(QUEUE_NAME, {
                connection: { url: config.redisUrl, maxRetriesPerRequest: null },
                defaultJobOptions: {
                    attempts: 5,
                    backoff: { type: 'exponential', delay: 2000 },
                    removeOnComplete: 1000,
                    removeOnFail: 5000,
                },
            });
        }
    }
    get inline() {
        return !this.queue;
    }
    register(name, handler) {
        this.handlers.set(name, handler);
    }
    /** Encola (o ejecuta en línea). jobId evita duplicados en BullMQ. */
    async enqueue(name, data, opts = {}) {
        if (this.queue) {
            await this.queue.add(name, data, opts);
            return undefined;
        }
        const h = this.handlers.get(name);
        if (!h) {
            this.log.warn(`Sin manejador para ${name}; trabajo descartado`);
            return undefined;
        }
        return h(data);
    }
    /** Solo en el proceso Worker: procesa la cola y programa la corrida mensual. */
    async startWorker() {
        if (!this.queue || !this.config.redisUrl) {
            this.log.warn('Sin REDIS_URL: la cola corre en línea dentro de la API');
            return;
        }
        this.worker = new Worker(QUEUE_NAME, async (job) => {
            const h = this.handlers.get(job.name);
            if (!h)
                throw new Error(`Sin manejador para ${job.name}`);
            return h(job.data);
        }, { connection: { url: this.config.redisUrl, maxRetriesPerRequest: null }, concurrency: 4 });
        this.worker.on('failed', (job, err) => this.log.error(`Trabajo ${job?.name} ${job?.id} falló: ${err.message}`));
        // Corrida mensual de facturación: día 1 a las 06:00 UTC (01:00 en Colombia).
        await this.queue.upsertJobScheduler('billing-monthly', { pattern: '0 6 1 * *' }, { name: 'billing-monthly', data: {} });
        this.log.log('Worker de cola iniciado');
    }
    async onModuleDestroy() {
        await this.worker?.close();
        await this.queue?.close();
    }
};
QueueService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [AppConfig])
], QueueService);
export { QueueService };
//# sourceMappingURL=queue.service.js.map