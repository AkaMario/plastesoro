import { Controller, Get } from '@nestjs/common';
import { AppConfig } from '../common/config.js';
import { DbService } from '../common/db.service.js';
import { QueueService } from '../common/queue.service.js';
import { Public } from '../common/roles.js';
import { PayoutsService } from '../payouts/payouts.service.js';

@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DbService,
    private readonly queue: QueueService,
    private readonly config: AppConfig,
    private readonly payouts: PayoutsService,
  ) {}

  @Get()
  @Public()
  async health() {
    const t0 = Date.now();
    const r = await this.db.one(
      `select postgis_lib_version() as postgis, (select max(version) from schema_migrations) as migration`,
    );
    return {
      status: 'ok',
      db: { latencyMs: Date.now() - t0, postgis: r?.postgis, migration: r?.migration },
      queue: this.queue.inline ? 'inline' : 'bullmq',
      mqtt: this.config.mqttUrl ? 'configured' : 'disabled',
      auth: this.config.authEnabled ? 'enabled' : 'disabled',
      payouts: { provider: this.payouts.provider().name, live: this.payouts.provider().live },
    };
  }
}
