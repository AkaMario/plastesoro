import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BLOCK_FILL_PICKUP_THRESHOLD, LOW_BATTERY_PCT } from '@plastesoro/contracts';
import { AuditService } from '../common/audit.service.js';
import { AppConfig } from '../common/config.js';
import { DbService, type Queryable } from '../common/db.service.js';
import { NotificationsService } from '../common/notifications.service.js';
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
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async event(c: Queryable | null, nodeId: string, type: string, payload: object = {}, blockId: string | null = null) {
    await (c ?? this.db.pool).query(
      `insert into node_events (node_id, block_id, type, payload) values ($1, $2, $3, $4)`,
      [nodeId, blockId, type, JSON.stringify(payload)],
    );
  }

  events(nodeId: string, f: { type?: string; limit?: number }) {
    return this.db.query(
      `select * from node_events where node_id = $1 and ($2::text is null or type = $2) order by id desc limit $3`,
      [nodeId, f.type ?? null, f.limit ?? 100],
    );
  }

  // ───────────── Mantenimiento ─────────────

  async openMaintenance(nodeId: string, b: { kind: string; description: string; setMaintenanceStatus?: boolean; actorUserId: string | null }) {
    const id = await this.db.tx(async (c) => {
      const node = (await c.query(`select id, status, organization_id from nodes where id = $1 for update`, [nodeId])).rows[0];
      if (!node) throw new NotFoundException('Nodo no encontrado');
      const m = (await c.query(
        `insert into node_maintenance (node_id, kind, description, opened_by) values ($1, $2, $3, $4) returning *`,
        [nodeId, b.kind, b.description, b.actorUserId],
      )).rows[0];
      await this.event(c, nodeId, 'MAINTENANCE_OPENED', { maintenanceId: m.id, kind: b.kind });
      if (b.setMaintenanceStatus && node.status === 'ACTIVE') {
        await c.query(`update nodes set status = 'MAINTENANCE' where id = $1`, [nodeId]);
        await this.event(c, nodeId, 'STATUS_CHANGED', { from: node.status, to: 'MAINTENANCE', maintenanceId: m.id });
      }
      await this.notifications.alert(c, {
        kind: 'NODE_MAINTENANCE', severity: 'INFO', nodeId, organizationId: node.organization_id,
        message: `Mantenimiento ${b.kind} abierto: ${b.description}`, dedupeKey: `NODE_MAINTENANCE:${m.id}`,
      });
      return m.id;
    });
    return this.db.one(`select * from node_maintenance where id = $1`, [id]);
  }

  async closeMaintenance(maintenanceId: string, b: { resolution: string; reactivate?: boolean; actorUserId: string | null }) {
    return this.db.tx(async (c) => {
      const m = (await c.query(`select * from node_maintenance where id = $1 for update`, [maintenanceId])).rows[0];
      if (!m) throw new NotFoundException('Mantenimiento no encontrado');
      if (m.status !== 'OPEN') throw new ConflictException('El mantenimiento ya está cerrado');
      const done = (await c.query(
        `update node_maintenance set status = 'DONE', resolution = $2, closed_by = $3, closed_at = now() where id = $1 returning *`,
        [maintenanceId, b.resolution, b.actorUserId],
      )).rows[0];
      await this.event(c, m.node_id, 'MAINTENANCE_CLOSED', { maintenanceId });
      await c.query(`update alerts set resolved_at = now(), resolved_by = $2 where dedupe_key = $1 and resolved_at is null`, [`NODE_MAINTENANCE:${maintenanceId}`, b.actorUserId]);
      if (b.reactivate) {
        const r = await c.query(`update nodes set status = 'ACTIVE' where id = $1 and status = 'MAINTENANCE' returning id`, [m.node_id]);
        if (r.rowCount) await this.event(c, m.node_id, 'STATUS_CHANGED', { from: 'MAINTENANCE', to: 'ACTIVE', maintenanceId });
      }
      return done;
    });
  }

  maintenance(nodeId: string) {
    return this.db.query(`select * from node_maintenance where node_id = $1 order by opened_at desc limit 200`, [nodeId]);
  }

  async maintenanceNode(maintenanceId: string): Promise<string> {
    const m = await this.db.one(`select node_id from node_maintenance where id = $1`, [maintenanceId]);
    if (!m) throw new NotFoundException('Mantenimiento no encontrado');
    return m.node_id;
  }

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
      await this.audit.record(c, { action: 'node.create', table: 'nodes', id: nodeId, after: { ...b, blocks } });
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

  /**
   * Cambia el nombre, la ubicación o la zona de una garita. Si se mueve y no se indica zona, la zona
   * se recalcula con PostGIS (la de mayor multiplicador que cubra el punto nuevo). No se puede mover
   * con una recolección pendiente: el driver va con la geocerca de la ubicación anterior.
   */
  async update(nodeId: string, b: { name?: string; lat?: number; lng?: number; zoneId?: string; reason?: string }) {
    const moving = b.lat !== undefined && b.lng !== undefined;
    await this.db.tx(async (c) => {
      const before = (await c.query(
        `select n.name, n.zone_id, ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng
           from nodes n where n.id = $1 for update`,
        [nodeId],
      )).rows[0];
      if (!before) throw new NotFoundException('Nodo no encontrado');
      if (moving) {
        const pendiente = (await c.query(
          `select 1 from pickup_orders where $1 = any(node_ids) and status in ('PENDING','ASSIGNED','IN_PROGRESS')
           union all
           select 1 from lots where node_id = $1 and state = 'BLOCK_LOCKED_AWAITING_PICKUP'
           limit 1`,
          [nodeId],
        )).rowCount;
        if (pendiente) throw new ConflictException('La garita tiene una recolección pendiente: muévela cuando el driver la recoja');
      }
      const after = (await c.query(
        `update nodes n set
            name = coalesce($2, n.name),
            location = case when $5 then ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography else n.location end,
            zone_id = case
              when $6::uuid is not null then $6::uuid
              when $5 then (select z.id from zones z where ST_Covers(z.area, ST_SetSRID(ST_MakePoint($4, $3), 4326)) order by z.multiplier desc limit 1)
              else n.zone_id end
          where n.id = $1
          returning n.name, n.zone_id, ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng`,
        [nodeId, b.name ?? null, b.lat ?? null, b.lng ?? null, moving, b.zoneId ?? null],
      )).rows[0];
      const movedMeters = moving
        ? Math.round(Number((await c.query(
            `select ST_Distance(ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography) as d`,
            [before.lat, before.lng, after.lat, after.lng],
          )).rows[0].d))
        : 0;
      await this.audit.record(c, {
        action: moving ? 'node.relocate' : 'node.update', table: 'nodes', id: nodeId,
        before, after: { ...after, movedMeters, reason: b.reason ?? null },
      });
    });
    return this.get(nodeId);
  }

  list(f: { organizationId?: string | null; status?: string }) {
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
      await this.event(c, id, 'STATUS_CHANGED', { to: 'ACTIVE', activation: true });
      await this.audit.record(c, { action: 'node.activate', table: 'nodes', id });
    });
    return this.get(id);
  }

  async setStatus(id: string, status: string) {
    await this.db.tx(async (c) => {
      const before = (await c.query(`select status from nodes where id = $1 for update`, [id])).rows[0];
      if (!before) throw new NotFoundException('Nodo no encontrado');
      await c.query(`update nodes set status = $2 where id = $1`, [id, status]);
      if (before.status !== status) await this.event(c, id, 'STATUS_CHANGED', { from: before.status, to: status });
      await this.audit.record(c, { action: 'node.status', table: 'nodes', id, before, after: { status } });
    });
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
      // Batería baja: evento en la bitácora y una sola alerta abierta por nodo.
      for (const nodeId of nodeIds) {
        const pct = Math.min(...records.filter((r) => r.nodeId === nodeId && r.batteryPct !== undefined).map((r) => r.batteryPct as number));
        if (Number.isFinite(pct) && pct < LOW_BATTERY_PCT) {
          const open = await c.query(`select 1 from alerts where dedupe_key = $1 and resolved_at is null`, [`LOW_BATTERY:${nodeId}`]);
          if (!open.rowCount) {
            await this.event(c, nodeId, 'LOW_BATTERY', { batteryPct: pct });
            const org = (await c.query(`select organization_id from nodes where id = $1`, [nodeId])).rows[0];
            await this.notifications.alert(c, {
              kind: 'LOW_BATTERY', severity: pct < 10 ? 'CRITICAL' : 'WARN', nodeId, organizationId: org?.organization_id,
              message: `Batería de la garita al ${pct}%`, payload: { batteryPct: pct }, dedupeKey: `LOW_BATTERY:${nodeId}`,
            });
          }
        }
      }
    });
    for (const id of sealed) await this.lots.afterSeal(id);
    return { stored, sealedLots: sealed };
  }

  /** La caneca valida el token de puerta trasera que le presenta el driver (un solo uso). */
  async verifyRearDoor(nodeId: string, token: string) {
    try {
      const v = this.tokens.verify<{ nodeId: string; orderId: string; driverId: string }>('rear-door', token);
      if (v.payload.nodeId !== nodeId) throw new ForbiddenException('El token es de otro nodo');
      await this.tokens.consume(this.db.pool, 'rear-door', v.jti, v.exp);
      await this.event(null, nodeId, 'REAR_DOOR_OPENED', { orderId: v.payload.orderId, driverId: v.payload.driverId });
      return { open: true, nodeId, orderId: v.payload.orderId, driverId: v.payload.driverId };
    } catch (err: any) {
      // Intento fallido de abrir la puerta trasera: queda en la bitácora (no guarda el token).
      const exists = await this.db.one(`select 1 from nodes where id = $1`, [nodeId]);
      if (exists) await this.event(null, nodeId, 'REAR_DOOR_DENIED', { reason: err?.message ?? 'error' });
      throw err;
    }
  }
}
