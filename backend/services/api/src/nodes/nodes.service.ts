import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BLOCK_FILL_PICKUP_THRESHOLD } from '@plastesoro/contracts';
import { AppConfig } from '../common/config.js';
import { DbService } from '../common/db.service.js';
import { TokensService } from '../common/tokens.service.js';
import { BillingService } from '../billing/billing.service.js';
import { LotsService } from '../lots/lots.service.js';

export interface TelemetryRecord {
  nodeId: string;
  blockId?: string;
  level?: number;
  fillRatio: number;
  locked?: boolean;
  batteryPct?: number;
  reportedAt?: string;
}

const NODE_COLS = `n.id, n.code, n.name, n.organization_id, n.zone_id, n.status, n.firmware, n.setup_fee_cop, n.monthly_fee_cop,
  n.activated_at, n.last_seen_at, n.created_at, ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng,
  z.name as zone_name, z.kind as zone_kind, coalesce(z.multiplier, 1.0) as zone_multiplier`;

@Injectable()
export class NodesService {
  constructor(
    private readonly db: DbService,
    private readonly tokens: TokensService,
    private readonly billing: BillingService,
    private readonly lots: LotsService,
    private readonly config: AppConfig,
  ) {}

  async create(b: {
    code: string; name: string; organizationId: string; lat: number; lng: number; zoneId?: string; firmware?: string;
    setupFeeCop?: number; monthlyFeeCop?: number; blocks?: { level: number; polymer?: string | null; capacityG?: number }[];
  }) {
    const blocks = b.blocks?.length
      ? b.blocks
      : [{ level: 1, polymer: 'PET' }, { level: 2, polymer: 'HDPE' }, { level: 3, polymer: 'PP' }, { level: 4, polymer: null }];
    const id = await this.db.tx(async (c) => {
      const r = await c.query(
        `insert into nodes (code, name, organization_id, location, zone_id, firmware, setup_fee_cop, monthly_fee_cop)
         values ($1, $2, $3, ST_SetSRID(ST_MakePoint($5, $4), 4326)::geography,
                 coalesce($6, (select z.id from zones z where ST_Covers(z.area, ST_SetSRID(ST_MakePoint($5, $4), 4326)) order by z.multiplier desc limit 1)),
                 $7, coalesce($8, 450000), coalesce($9, 380000))
         returning id`,
        [b.code, b.name, b.organizationId, b.lat, b.lng, b.zoneId ?? null, b.firmware ?? null, b.setupFeeCop ?? null, b.monthlyFeeCop ?? null],
      );
      const nodeId = r.rows[0].id;
      for (const bl of blocks) {
        await c.query(
          `insert into node_blocks (node_id, level, polymer, capacity_g) values ($1, $2, $3, coalesce($4, 20000))`,
          [nodeId, bl.level, bl.polymer ?? null, bl.capacityG ?? null],
        );
      }
      return nodeId;
    });
    return this.get(id);
  }

  list(f: { organizationId?: string; status?: string }) {
    return this.db.query(
      `select ${NODE_COLS} from nodes n left join zones z on z.id = n.zone_id
        where ($1::uuid is null or n.organization_id = $1) and ($2::text is null or n.status = $2)
        order by n.code limit 1000`,
      [f.organizationId ?? null, f.status ?? null],
    );
  }

  async get(id: string) {
    const node = await this.db.one(`select ${NODE_COLS} from nodes n left join zones z on z.id = n.zone_id where n.id = $1`, [id]);
    if (!node) throw new NotFoundException('Nodo no encontrado');
    const blocks = await this.db.query(`select * from node_blocks where node_id = $1 order by level`, [id]);
    return { ...node, blocks };
  }

  /** Activa el nodo y genera el cargo de instalación (una sola vez). */
  async activate(id: string) {
    await this.db.tx(async (c) => {
      const r = await c.query(
        `update nodes set status = 'ACTIVE', activated_at = coalesce(activated_at, now()) where id = $1 returning id`,
        [id],
      );
      if (!r.rows[0]) throw new NotFoundException('Nodo no encontrado');
      await this.billing.setupCharge(c, id);
    });
    return this.get(id);
  }

  async setStatus(id: string, status: string) {
    const r = await this.db.one(`update nodes set status = $2 where id = $1 returning id`, [id, status]);
    if (!r) throw new NotFoundException('Nodo no encontrado');
    return this.get(id);
  }

  /** QR dinámico firmado que muestra la pantalla de la garita (TTL corto). */
  async qr(id: string) {
    const node = await this.db.one(`select id, status from nodes where id = $1`, [id]);
    if (!node) throw new NotFoundException('Nodo no encontrado');
    if (node.status !== 'ACTIVE') throw new ConflictException('El nodo no está activo');
    const t = this.tokens.sign('qr', { nodeId: id }, this.config.qrTtlSeconds);
    return { nodeId: id, token: t.token, expiresAt: t.expiresAt, ttlSeconds: this.config.qrTtlSeconds };
  }

  /** El usuario escanea el QR: abre una sesión de depósito en ese nodo. Un QR, un uso. */
  async claim(b: { token: string; userId: string }) {
    const v = this.tokens.verify<{ nodeId: string }>('qr', b.token);
    return this.db.tx(async (c) => {
      const u = await c.query(`select id from users where id = $1`, [b.userId]);
      if (!u.rows[0]) throw new NotFoundException('Usuario no encontrado');
      await this.tokens.consume(c, 'qr', v.jti, v.exp);
      await c.query(`update node_sessions set closed_at = now() where node_id = $1 and closed_at is null`, [v.payload.nodeId]);
      const r = await c.query(
        `insert into node_sessions (node_id, user_id, token_jti, expires_at)
         values ($1, $2, $3, now() + make_interval(secs => $4)) returning *`,
        [v.payload.nodeId, b.userId, v.jti, this.config.sessionTtlSeconds],
      );
      return r.rows[0];
    });
  }

  /**
   * Telemetría de bloques (HTTP o lote desde el Worker MQTT). Actualiza el llenado; si un bloque
   * con lote abierto llega al 80 %, sella el lote y encola el despacho.
   */
  async ingestTelemetry(records: TelemetryRecord[]) {
    if (!records.length) return { stored: 0, sealedLots: [] as string[] };
    const sealed: string[] = [];
    let stored = 0;
    await this.db.tx(async (c) => {
      for (const t of records) {
        const r = await c.query(
          `select * from node_blocks where node_id = $1 and (($2::uuid is not null and id = $2) or ($2::uuid is null and level = $3)) for update`,
          [t.nodeId, t.blockId ?? null, t.level ?? null],
        );
        const block = r.rows[0];
        if (!block) continue;
        const fill = Math.max(0, Math.min(1, t.fillRatio));
        await c.query(
          `insert into block_telemetry (node_id, block_id, fill_ratio, locked, battery_pct, reported_at)
           values ($1, $2, $3, $4, $5, coalesce($6::timestamptz, now()))`,
          [t.nodeId, block.id, fill, t.locked ?? block.locked, t.batteryPct ?? null, t.reportedAt ?? null],
        );
        stored++;
        await c.query(`update node_blocks set fill_ratio = $2, updated_at = now() where id = $1`, [block.id, fill]);
        if (fill >= BLOCK_FILL_PICKUP_THRESHOLD && block.current_lot_id && !block.locked) {
          const lot = await c.query(`select id, state from lots where id = $1`, [block.current_lot_id]);
          if (lot.rows[0]?.state === 'CAPTURED_PENDING_AUDIT') {
            await this.lots.seal(c, lot.rows[0].id, null, null, 'TELEMETRY_80');
            sealed.push(lot.rows[0].id);
          }
        }
      }
      const nodeIds = [...new Set(records.map((r) => r.nodeId))];
      await c.query(`update nodes set last_seen_at = now() where id = any($1::uuid[])`, [nodeIds]);
    });
    for (const id of sealed) await this.lots.afterSeal(id);
    return { stored, sealedLots: sealed };
  }

  /** La caneca valida el token de puerta trasera que le presenta el driver (un solo uso). */
  async verifyRearDoor(nodeId: string, token: string) {
    const v = this.tokens.verify<{ nodeId: string; orderId: string; driverId: string }>('rear-door', token);
    if (v.payload.nodeId !== nodeId) throw new ForbiddenException('El token es de otro nodo');
    await this.tokens.consume(this.db.pool, 'rear-door', v.jti, v.exp);
    return { open: true, nodeId, orderId: v.payload.orderId, driverId: v.payload.driverId };
  }
}
