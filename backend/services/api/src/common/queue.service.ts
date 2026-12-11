import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, type JobsOptions } from 'bullmq';
import { AppConfig } from './config.js';

export type JobName = 'dispatch' | 'settle' | 'billing-monthly' | 'payout-submit';
type Handler = (data: any) => Promise<unknown>;

export const QUEUE_NAME = 'plastesoro';

/**
 * Cola de trabajos. Con REDIS_URL usa BullMQ (la API encola, el Worker procesa).
 * Sin REDIS_URL corre el trabajo en línea, para desarrollo y pruebas sin Redis.
 */
@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly log = new Logger('Cola');
  private readonly handlers = new Map<JobName, Handler>();
  private queue?: Queue;
  private worker?: Worker;

  constructor(private readonly config: AppConfig) {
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

  get inline(): boolean {
    return !this.queue;
  }

  register(name: JobName, handler: Handler) {
    this.handlers.set(name, handler);
  }

  /** Encola (o ejecuta en línea). jobId evita duplicados en BullMQ. */
  async enqueue(name: JobName, data: object, opts: JobsOptions = {}): Promise<unknown> {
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
  async startWorker(): Promise<void> {
    if (!this.queue || !this.config.redisUrl) {
      this.log.warn('Sin REDIS_URL: la cola corre en línea dentro de la API');
      return;
    }
    this.worker = new Worker(
      QUEUE_NAME,
      async (job) => {
        const h = this.handlers.get(job.name as JobName);
        if (!h) throw new Error(`Sin manejador para ${job.name}`);
        return h(job.data);
      },
      { connection: { url: this.config.redisUrl, maxRetriesPerRequest: null }, concurrency: 4 },
    );
    this.worker.on('failed', (job, err) => this.log.error(`Trabajo ${job?.name} ${job?.id} falló: ${err.message}`));
    // Corrida mensual de facturación: día 1 a las 06:00 UTC (01:00 en Colombia).
    await this.queue.upsertJobScheduler('billing-monthly', { pattern: '0 6 1 * *' }, { name: 'billing-monthly', data: {} });
    this.log.log('Worker de cola iniciado');
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }
}
