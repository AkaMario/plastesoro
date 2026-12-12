var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Controller, Get } from '@nestjs/common';
import { AppConfig } from '../common/config.js';
import { DbService } from '../common/db.service.js';
import { QueueService } from '../common/queue.service.js';
import { Public } from '../common/roles.js';
import { PayoutsService } from '../payouts/payouts.service.js';
let HealthController = class HealthController {
    constructor(db, queue, config, payouts) {
        this.db = db;
        this.queue = queue;
        this.config = config;
        this.payouts = payouts;
    }
    async health() {
        const t0 = Date.now();
        const r = await this.db.one(`select postgis_lib_version() as postgis, (select max(version) from schema_migrations) as migration`);
        return {
            status: 'ok',
            db: { latencyMs: Date.now() - t0, postgis: r?.postgis, migration: r?.migration },
            queue: this.queue.inline ? 'inline' : 'bullmq',
            mqtt: this.config.mqttUrl ? 'configured' : 'disabled',
            auth: this.config.authEnabled ? 'enabled' : 'disabled',
            payouts: { provider: this.payouts.provider().name, live: this.payouts.provider().live },
        };
    }
};
__decorate([
    Get(),
    Public(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], HealthController.prototype, "health", null);
HealthController = __decorate([
    Controller('health'),
    __metadata("design:paramtypes", [DbService,
        QueueService,
        AppConfig,
        PayoutsService])
], HealthController);
export { HealthController };
//# sourceMappingURL=health.controller.js.map