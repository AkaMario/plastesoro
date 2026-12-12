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
import { MQTT_TOPICS } from '@plastesoro/contracts';
import { Redis } from 'ioredis';
import mqtt from 'mqtt';
import { AppConfig } from '../common/config.js';
import { parse } from '../common/zod.js';
import { depositSchema } from '../deposits/deposits.controller.js';
import { DepositsService } from '../deposits/deposits.service.js';
import { NodesService } from '../nodes/nodes.service.js';
const BUFFER_KEY = 'plastesoro:telemetry:buffer';
const TOPIC_RE = /^plastesoro\/nodes\/([0-9a-f-]{36})\/(telemetry|deposits)$/i;
/**
 * Ingesta MQTT del Worker:
 * - telemetría: se acumula (Redis si hay REDIS_URL, si no memoria) y se escribe por lotes cada 2 s;
 * - depósitos: se verifican con HMAC y se procesan de a uno, con idempotencia.
 */
let MqttIngestService = class MqttIngestService {
    constructor(config, nodes, deposits) {
        this.config = config;
        this.nodes = nodes;
        this.deposits = deposits;
        this.log = new Logger('MQTT');
        this.memory = [];
        this.chain = Promise.resolve();
        this.flushing = false;
    }
    async start() {
        if (!this.config.mqttUrl) {
            this.log.warn('Sin MQTT_URL: ingesta MQTT desactivada');
            return;
        }
        if (this.config.redisUrl)
            this.redis = new Redis(this.config.redisUrl, { maxRetriesPerRequest: null });
        this.client = mqtt.connect(this.config.mqttUrl, {
            username: this.config.mqttUsername,
            password: this.config.mqttPassword,
            clientId: `plastesoro-worker-${process.pid}`,
            clean: false,
            reconnectPeriod: 2000,
        });
        this.client.on('connect', () => {
            this.log.log('Conectado al broker');
            this.client.subscribe([MQTT_TOPICS.allTelemetry, MQTT_TOPICS.allDeposits], { qos: 1 });
        });
        this.client.on('error', (err) => this.log.error(err.message));
        this.client.on('message', (topic, payload) => {
            this.onMessage(topic, payload).catch((err) => this.log.error(`${topic}: ${err.message}`));
        });
        this.timer = setInterval(() => void this.flush(), this.config.telemetryFlushMs);
    }
    async onMessage(topic, payload) {
        const m = TOPIC_RE.exec(topic);
        if (!m)
            return;
        const nodeId = m[1].toLowerCase();
        const data = JSON.parse(payload.toString('utf8'));
        if (m[2] === 'telemetry') {
            const records = (data.blocks ?? []).map((b) => ({
                nodeId, blockId: b.blockId, level: b.level, fillRatio: Number(b.fillRatio), locked: b.locked,
                batteryPct: data.batteryPct, reportedAt: data.reportedAt,
            }));
            if (this.redis)
                await this.redis.rpush(BUFFER_KEY, ...records.map((r) => JSON.stringify(r)));
            else
                this.memory.push(...records);
            return;
        }
        // Depósitos: en serie, con firma obligatoria y el nodo del tópico.
        this.chain = this.chain.then(async () => {
            const e = parse(depositSchema, data);
            if (e.nodeId !== nodeId)
                throw new Error('nodeId del evento distinto al del tópico');
            const r = await this.deposits.ingest(e, { requireSignature: true });
            this.client?.publish(MQTT_TOPICS.commands(nodeId), JSON.stringify({ type: 'DEPOSIT_ACK', idempotencyKey: e.idempotencyKey, depositId: r.deposit?.id, replay: r.replay, lotSealed: r.lotSealed }), { qos: 1 });
        }).catch((err) => this.log.error(`Depósito rechazado: ${err.message}`));
    }
    /** Escribe la telemetría acumulada en un solo lote. */
    async flush() {
        if (this.flushing)
            return;
        this.flushing = true;
        try {
            let batch;
            if (this.redis) {
                const [[, items]] = (await this.redis.multi().lrange(BUFFER_KEY, 0, 999).ltrim(BUFFER_KEY, 1000, -1).exec());
                batch = items.map((s) => JSON.parse(s));
            }
            else {
                batch = this.memory.splice(0, 1000);
            }
            if (batch.length) {
                const r = await this.nodes.ingestTelemetry(batch);
                this.log.debug(`Telemetría: ${r.stored} registro(s), ${r.sealedLots.length} lote(s) sellado(s)`);
            }
        }
        catch (err) {
            this.log.error(`Error escribiendo telemetría: ${err.message}`);
        }
        finally {
            this.flushing = false;
        }
    }
    async onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
        await this.flush();
        await this.client?.endAsync();
        await this.redis?.quit();
    }
};
MqttIngestService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [AppConfig,
        NodesService,
        DepositsService])
], MqttIngestService);
export { MqttIngestService };
//# sourceMappingURL=mqtt-ingest.service.js.map