import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { MQTT_TOPICS, type DepositEvent } from '@plastesoro/contracts';
import { Redis } from 'ioredis';
import mqtt, { type MqttClient } from 'mqtt';
import { AppConfig } from '../common/config.js';
import { parse } from '../common/zod.js';
import { depositSchema } from '../deposits/deposits.controller.js';
import { DepositsService } from '../deposits/deposits.service.js';
import { NodesService, type TelemetryRecord } from '../nodes/nodes.service.js';

const BUFFER_KEY = 'plastesoro:telemetry:buffer';
const TOPIC_RE = /^plastesoro\/nodes\/([0-9a-f-]{36})\/(telemetry|deposits)$/i;

/**
 * Ingesta MQTT del Worker:
 * - telemetría: se acumula (Redis si hay REDIS_URL, si no memoria) y se escribe por lotes cada 2 s;
 * - depósitos: se verifican con HMAC y se procesan de a uno, con idempotencia.
 */
@Injectable()
export class MqttIngestService implements OnModuleDestroy {
  private readonly log = new Logger('MQTT');
  private client?: MqttClient;
  private redis?: Redis;
  private memory: TelemetryRecord[] = [];
  private timer?: NodeJS.Timeout;
  private chain: Promise<unknown> = Promise.resolve();
  private flushing = false;

  constructor(
    private readonly config: AppConfig,
    private readonly nodes: NodesService,
    private readonly deposits: DepositsService,
  ) {}

  async start() {
    if (!this.config.mqttUrl) {
      this.log.warn('Sin MQTT_URL: ingesta MQTT desactivada');
      return;
    }
    if (this.config.redisUrl) this.redis = new Redis(this.config.redisUrl, { maxRetriesPerRequest: null });
    this.client = mqtt.connect(this.config.mqttUrl, {
      username: this.config.mqttUsername,
      password: this.config.mqttPassword,
      clientId: `plastesoro-worker-${process.pid}`,
      clean: false,
      reconnectPeriod: 2000,
    });
    this.client.on('connect', () => {
      this.log.log('Conectado al broker');
      this.client!.subscribe([MQTT_TOPICS.allTelemetry, MQTT_TOPICS.allDeposits], { qos: 1 });
    });
    this.client.on('error', (err) => this.log.error(err.message));
    this.client.on('message', (topic, payload) => {
      this.onMessage(topic, payload).catch((err) => this.log.error(`${topic}: ${err.message}`));
    });
    this.timer = setInterval(() => void this.flush(), this.config.telemetryFlushMs);
  }

  private async onMessage(topic: string, payload: Buffer) {
    const m = TOPIC_RE.exec(topic);
    if (!m) return;
    const nodeId = m[1].toLowerCase();
    const data = JSON.parse(payload.toString('utf8'));
    if (m[2] === 'telemetry') {
      const records: TelemetryRecord[] = (data.blocks ?? []).map((b: any) => ({
        nodeId, blockId: b.blockId, level: b.level, fillRatio: Number(b.fillRatio), locked: b.locked,
        batteryPct: data.batteryPct, reportedAt: data.reportedAt,
      }));
      if (this.redis) await this.redis.rpush(BUFFER_KEY, ...records.map((r) => JSON.stringify(r)));
      else this.memory.push(...records);
      return;
    }
    // Depósitos: en serie, con firma obligatoria y el nodo del tópico.
    this.chain = this.chain.then(async () => {
      const e = parse(depositSchema, data) as DepositEvent;
      if (e.nodeId !== nodeId) throw new Error('nodeId del evento distinto al del tópico');
      const r = await this.deposits.ingest(e, { requireSignature: true });
      this.client?.publish(
        MQTT_TOPICS.commands(nodeId),
        JSON.stringify({ type: 'DEPOSIT_ACK', idempotencyKey: e.idempotencyKey, depositId: r.deposit?.id, replay: r.replay, lotSealed: r.lotSealed }),
        { qos: 1 },
      );
    }).catch((err) => this.log.error(`Depósito rechazado: ${err.message}`));
  }

  /** Escribe la telemetría acumulada en un solo lote. */
  async flush() {
    if (this.flushing) return;
    this.flushing = true;
    try {
      let batch: TelemetryRecord[];
      if (this.redis) {
        const [[, items]] = (await this.redis.multi().lrange(BUFFER_KEY, 0, 999).ltrim(BUFFER_KEY, 1000, -1).exec()) as [[null, string[]], unknown];
        batch = items.map((s) => JSON.parse(s));
      } else {
        batch = this.memory.splice(0, 1000);
      }
      if (batch.length) {
        const r = await this.nodes.ingestTelemetry(batch);
        this.log.debug(`Telemetría: ${r.stored} registro(s), ${r.sealedLots.length} lote(s) sellado(s)`);
      }
    } catch (err: any) {
      this.log.error(`Error escribiendo telemetría: ${err.message}`);
    } finally {
      this.flushing = false;
    }
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.flush();
    await this.client?.endAsync();
    await this.redis?.quit();
  }
}
