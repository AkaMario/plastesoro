import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { transitionLot, type LotState } from '@plastesoro/contracts';
import { randomBytes } from 'node:crypto';
import { AppConfig } from '../common/config.js';
import { DbService, type Queryable } from '../common/db.service.js';
import { QueueService } from '../common/queue.service.js';
import { currentPeriod } from '../common/zod.js';
import { BillingService } from '../billing/billing.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { LedgerService, type UserLotShare } from '../ledger/ledger.service.js';

const STAMP: Partial<Record<LotState, string>> = {
  BLOCK_LOCKED_AWAITING_PICKUP: 'locked_at',
  IN_TRANSIT: 'collected_at',
  AUDITED_APPROVED: 'audited_at',
  REJECTED: 'audited_at',
  SETTLED: 'settled_at',
};

export function newSealCode(): string {
  return `PS-${randomBytes(5).toString('hex').toUpperCase()}`;
}

@Injectable()
export class LotsService {
  private readonly log = new Logger('Lotes');

  constructor(
    private readonly db: DbService,
    private readonly ledger: LedgerService,
    private readonly identity: IdentityService,
    private readonly billing: BillingService,
    private readonly queue: QueueService,
    private readonly config: AppConfig,
  ) {
    queue.register('settle', (d: { lotId: string }) => this.settle(d.lotId));
  }

  // ───────────── Lecturas ─────────────

  list(f: { state?: string; nodeId?: string; pickupOrderId?: string; limit?: number }) {
    return this.db.query(
      `select l.*, n.code as node_code from lots l join nodes n on n.id = l.node_id
        where ($1::text is null or l.state = $1) and ($2::uuid is null or l.node_id = $2)
          and ($3::uuid is null or l.pickup_order_id = $3)
        order by l.created_at desc limit $4`,
      [f.state ?? null, f.nodeId ?? null, f.pickupOrderId ?? null, f.limit ?? 200],
    );
  }

  async get(id: string) {
    const lot = await this.db.one(
      `select l.*, n.code as node_code, n.organization_id, b.level as block_level
         from lots l join nodes n on n.id = l.node_id join node_blocks b on b.id = l.block_id where l.id = $1`,
      [id],
    );
    if (!lot) throw new NotFoundException('Lote no encontrado');
    const deposits = await this.db.query(
      `select id, user_id, polymer, weight_g, value_cop, advance_cop, zone_multiplier, captured_at
         from deposits where lot_id = $1 and accepted order by captured_at`,
      [id],
    );
    return { ...lot, deposits };
  }

  async history(id: string) {
    await this.get(id);
    return this.db.query(`select * from lot_events where lot_id = $1 order by id`, [id]);
  }

  // ───────────── FSM ─────────────

  /** Bloquea el lote, valida la transición con contracts y registra el evento. */
  async transition(c: Queryable, lotId: string, to: LotState, actor: string | null, payload: object = {}, extra: Record<string, unknown> = {}) {
    const r = await c.query(`select * from lots where id = $1 for update`, [lotId]);
    const lot = r.rows[0];
    if (!lot) throw new NotFoundException('Lote no encontrado');
    transitionLot(lot.state as LotState, to);
    const sets = ['state = $2'];
    const params: unknown[] = [lotId, to];
    const stamp = STAMP[to];
    if (stamp && !(stamp in extra)) sets.push(`${stamp} = now()`);
    for (const [k, v] of Object.entries(extra)) {
      params.push(v);
      sets.push(`${k} = $${params.length}`);
    }
    const u = await c.query(`update lots set ${sets.join(', ')} where id = $1 returning *`, params);
    await c.query(
      `insert into lot_events (lot_id, from_state, to_state, actor_user_id, payload) values ($1, $2, $3, $4, $5)`,
      [lotId, lot.state, to, actor, JSON.stringify(payload)],
    );
    return u.rows[0];
  }

  /** Lote abierto del bloque; lo crea si no hay. Requiere el bloque bloqueado FOR UPDATE. */
  async openLotFor(c: Queryable, block: { id: string; node_id: string; polymer: string | null; current_lot_id: string | null }, polymer: string | null) {
    if (block.current_lot_id) {
      const r = await c.query(`select * from lots where id = $1 and state = 'CAPTURED_PENDING_AUDIT'`, [block.current_lot_id]);
      if (r.rows[0]) return r.rows[0];
    }
    const r = await c.query(
      `insert into lots (node_id, block_id, polymer) values ($1, $2, $3) returning *`,
      [block.node_id, block.id, block.polymer ?? polymer],
    );
    const lot = r.rows[0];
    await c.query(`update node_blocks set current_lot_id = $2, updated_at = now() where id = $1`, [block.id, lot.id]);
    await c.query(
      `insert into lot_events (lot_id, from_state, to_state, payload) values ($1, null, 'CAPTURED_PENDING_AUDIT', $2)`,
      [lot.id, JSON.stringify({ event: 'OPENED', blockId: block.id })],
    );
    return lot;
  }

  /** Sella el lote con precinto y bloquea su bloque; la cascada pasa al siguiente nivel. */
  async seal(c: Queryable, lotId: string, sealCode: string | null, actor: string | null, reason: string) {
    const lot = await this.transition(c, lotId, 'BLOCK_LOCKED_AWAITING_PICKUP', actor, { reason }, { seal_code: sealCode ?? newSealCode() });
    await c.query(
      `update node_blocks set locked = true, current_lot_id = null, updated_at = now() where id = $1`,
      [lot.block_id],
    );
    return lot;
  }

  /** Encola el despacho tras confirmar la transacción. Un fallo aquí no deshace el sellado. */
  async afterSeal(lotId: string) {
    try {
      await this.queue.enqueue('dispatch', { lotId }, { jobId: `dispatch-${lotId}` });
    } catch (err: any) {
      this.log.error(`No se pudo encolar el despacho del lote ${lotId}: ${err.message}`);
    }
  }

  async lock(lotId: string, sealCode: string, actor: string | null) {
    const lot = await this.db.tx((c) => this.seal(c, lotId, sealCode, actor, 'MANUAL'));
    await this.afterSeal(lotId);
    return this.get(lot.id);
  }

  /** El driver escanea el precinto junto al nodo y asume la custodia. */
  async collect(lotId: string, b: { driverId: string; sealCode: string; lat: number; lng: number }) {
    await this.db.tx(async (c) => {
      const r = await c.query(
        `select l.*, ST_Distance(n.location, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography) as distance_m
           from lots l join nodes n on n.id = l.node_id where l.id = $1 for update of l`,
        [lotId, b.lat, b.lng],
      );
      const lot = r.rows[0];
      if (!lot) throw new NotFoundException('Lote no encontrado');
      if (lot.state !== 'BLOCK_LOCKED_AWAITING_PICKUP') transitionLot(lot.state, 'IN_TRANSIT');
      if (!lot.seal_code || lot.seal_code !== b.sealCode) throw new ForbiddenException('El precinto no coincide');
      if (lot.distance_m > this.config.geofenceMeters) {
        throw new ForbiddenException(`Fuera de la geocerca del nodo (${Math.round(lot.distance_m)} m > ${this.config.geofenceMeters} m)`);
      }
      if (!lot.pickup_order_id) throw new ConflictException('El lote no tiene orden de recolección asignada');
      const o = await c.query(
        `select po.*, fv.driver_user_id as vehicle_driver from pickup_orders po
           left join fleet_vehicles fv on fv.id = po.vehicle_id where po.id = $1 for update of po`,
        [lot.pickup_order_id],
      );
      const order = o.rows[0];
      if (!['ASSIGNED', 'IN_PROGRESS'].includes(order.status)) throw new ConflictException(`Orden en estado ${order.status}`);
      if (order.driver_user_id !== b.driverId && order.vehicle_driver !== b.driverId) {
        throw new ForbiddenException('El driver no es el asignado a la orden');
      }
      await this.transition(c, lotId, 'IN_TRANSIT', b.driverId, { sealCode: b.sealCode, distanceM: Math.round(lot.distance_m) }, { collected_by: b.driverId });
      await c.query(
        `update pickup_orders set status = 'IN_PROGRESS', started_at = coalesce(started_at, now()),
           driver_user_id = coalesce(driver_user_id, $2) where id = $1`,
        [order.id, b.driverId],
      );
      // El saco salió: el bloque queda vacío y vuelve a la cascada.
      await c.query(
        `update node_blocks set locked = false, fill_ratio = 0, updated_at = now() where id = $1 and current_lot_id is null`,
        [lot.block_id],
      );
    });
    return this.get(lotId);
  }

  /** Auditoría en Punto 2: aprobado dispara la liquidación; rechazado, la reversa. */
  async audit(
    lotId: string,
    b: { validatorId: string; approved: boolean; netWeightG?: number; purity?: number; reason?: string; offendingDepositIds?: string[]; photoUrl?: string },
  ) {
    if (b.approved) {
      if (b.netWeightG === undefined) throw new UnprocessableEntityException('netWeightG es obligatorio al aprobar');
      await this.db.tx((c) =>
        this.transition(c, lotId, 'AUDITED_APPROVED', b.validatorId, { netWeightG: b.netWeightG, purity: b.purity, photoUrl: b.photoUrl }, {
          audited_net_weight_g: b.netWeightG,
          purity: b.purity ?? null,
          audited_by: b.validatorId,
        }),
      );
      try {
        await this.queue.enqueue('settle', { lotId }, { jobId: `settle-${lotId}` });
      } catch (err: any) {
        this.log.error(`Liquidación del lote ${lotId} pendiente de reintento: ${err.message}`);
      }
      return this.get(lotId);
    }

    await this.db.tx(async (c) => {
      const lot = await this.transition(c, lotId, 'REJECTED', b.validatorId, {
        reason: b.reason, offendingDepositIds: b.offendingDepositIds ?? [], photoUrl: b.photoUrl,
      }, {
        audited_net_weight_g: b.netWeightG ?? null,
        purity: b.purity ?? null,
        audited_by: b.validatorId,
        rejection_reason: b.reason ?? null,
      });
      const shares = await this.shares(c, lot.id);
      await this.ledger.reversal(c, { lotId: lot.id, shares });
      // Penaliza solo a los infractores con evidencia; si no se indican, a todos un poco.
      if (b.offendingDepositIds?.length) {
        const r = await c.query(
          `select distinct user_id from deposits where lot_id = $1 and id = any($2::uuid[]) and user_id is not null`,
          [lot.id, b.offendingDepositIds],
        );
        await this.identity.adjustTrust(c, r.rows.map((x: any) => x.user_id), -10);
      } else {
        await this.identity.adjustTrust(c, shares.map((s) => s.userId), -5);
      }
    });
    return this.get(lotId);
  }

  /** Liquidación (split payment) idempotente. La llama la cola con reintentos. */
  async settle(lotId: string) {
    await this.db.tx(async (c) => {
      const r = await c.query(
        `select l.*, n.organization_id, o.price_per_kg_cop, po.channel
           from lots l join nodes n on n.id = l.node_id join organizations o on o.id = n.organization_id
           left join pickup_orders po on po.id = l.pickup_order_id
          where l.id = $1 for update of l`,
        [lotId],
      );
      const lot = r.rows[0];
      if (!lot) throw new NotFoundException('Lote no encontrado');
      if (lot.state === 'SETTLED') return;
      if (lot.state !== 'AUDITED_APPROVED') transitionLot(lot.state, 'SETTLED');

      const shares = await this.shares(c, lot.id);
      const kg = Number(lot.audited_net_weight_g) / 1000;
      const ratio = lot.estimated_weight_g > 0 ? Math.min(1, lot.audited_net_weight_g / lot.estimated_weight_g) : 1;
      const driverTariff = await c.query(`select cop_per_kg from tariffs where beneficiary = 'DRIVER' and polymer is null`);
      // La flota propia la paga la empresa; el flete solo va a drivers de la red abierta.
      const payDriver = lot.collected_by && lot.channel !== 'OWN_FLEET';
      const driverFee = payDriver ? Math.round(kg * Number(driverTariff.rows[0]?.cop_per_kg ?? 0)) : 0;
      const orgCharge = Math.round(kg * Number(lot.price_per_kg_cop));

      await this.ledger.release(c, {
        lotId: lot.id, shares, ratio, driverId: payDriver ? lot.collected_by : null, driverFee,
        orgId: lot.organization_id, orgCharge,
      });
      await this.billing.perKgCharge(c, { lotId: lot.id, organizationId: lot.organization_id, kg, amountCop: orgCharge, period: currentPeriod() });
      await this.transition(c, lot.id, 'SETTLED', null, { ratio, kg, driverFee, orgCharge });
      await this.identity.adjustTrust(c, shares.map((s) => s.userId), +1);
    });
    return this.get(lotId);
  }

  async dispute(lotId: string, b: { reason: string; actorUserId?: string }) {
    await this.db.tx((c) => this.transition(c, lotId, 'DISPUTED', b.actorUserId ?? null, { reason: b.reason }));
    return this.get(lotId);
  }

  /** Retenido y adelantado por usuario en el lote. */
  private async shares(c: Queryable, lotId: string): Promise<UserLotShare[]> {
    const r = await c.query(
      `select user_id, sum(value_cop)::bigint as hold, sum(advance_cop)::bigint as advance
         from deposits where lot_id = $1 and accepted and user_id is not null group by user_id order by user_id`,
      [lotId],
    );
    return r.rows.map((x: any) => ({ userId: x.user_id, hold: Number(x.hold), advance: Number(x.advance) }));
  }
}
