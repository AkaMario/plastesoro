var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { transitionLot } from '@plastesoro/contracts';
import { randomBytes } from 'node:crypto';
import { AppConfig } from '../common/config.js';
import { DbService } from '../common/db.service.js';
import { NotificationsService } from '../common/notifications.service.js';
import { QueueService } from '../common/queue.service.js';
import { currentPeriod } from '../common/zod.js';
import { BillingService } from '../billing/billing.service.js';
import { IdentityService } from '../identity/identity.service.js';
import { LedgerService } from '../ledger/ledger.service.js';
const STAMP = {
    BLOCK_LOCKED_AWAITING_PICKUP: 'locked_at',
    IN_TRANSIT: 'collected_at',
    AUDITED_APPROVED: 'audited_at',
    REJECTED: 'audited_at',
    SETTLED: 'settled_at',
};
export function newSealCode() {
    return `PS-${randomBytes(5).toString('hex').toUpperCase()}`;
}
let LotsService = class LotsService {
    constructor(db, ledger, identity, billing, queue, config, notifications) {
        this.db = db;
        this.ledger = ledger;
        this.identity = identity;
        this.billing = billing;
        this.queue = queue;
        this.config = config;
        this.notifications = notifications;
        this.log = new Logger('Lotes');
        queue.register('settle', (d) => this.settle(d.lotId));
    }
    // ───────────── Lecturas ─────────────
    list(f) {
        return this.db.query(`select l.*, n.code as node_code from lots l join nodes n on n.id = l.node_id
         left join pickup_orders po on po.id = l.pickup_order_id
         left join fleet_vehicles fv on fv.id = po.vehicle_id
        where ($1::text is null or l.state = $1) and ($2::uuid is null or l.node_id = $2)
          and ($3::uuid is null or l.pickup_order_id = $3)
          and ($5::uuid is null or n.organization_id = $5)
          and ($6::uuid is null or po.driver_user_id = $6 or fv.driver_user_id = $6)
        order by l.created_at desc limit $4`, [f.state ?? null, f.nodeId ?? null, f.pickupOrderId ?? null, f.limit ?? 200, f.organizationId ?? null, f.driverId ?? null]);
    }
    inspections(lotId) {
        return this.db.query(`select * from inspections where lot_id = $1 order by created_at`, [lotId]);
    }
    async get(id) {
        const lot = await this.db.one(`select l.*, n.code as node_code, n.organization_id, b.level as block_level
         from lots l join nodes n on n.id = l.node_id join node_blocks b on b.id = l.block_id where l.id = $1`, [id]);
        if (!lot)
            throw new NotFoundException('Lote no encontrado');
        const deposits = await this.db.query(`select id, user_id, polymer, weight_g, value_cop, advance_cop, zone_multiplier, captured_at
         from deposits where lot_id = $1 and accepted order by captured_at`, [id]);
        return { ...lot, deposits };
    }
    async history(id) {
        await this.get(id);
        return this.db.query(`select * from lot_events where lot_id = $1 order by id`, [id]);
    }
    // ───────────── FSM ─────────────
    /** Bloquea el lote, valida la transición con contracts y registra el evento. */
    async transition(c, lotId, to, actor, payload = {}, extra = {}) {
        const r = await c.query(`select * from lots where id = $1 for update`, [lotId]);
        const lot = r.rows[0];
        if (!lot)
            throw new NotFoundException('Lote no encontrado');
        transitionLot(lot.state, to);
        const sets = ['state = $2'];
        const params = [lotId, to];
        const stamp = STAMP[to];
        if (stamp && !(stamp in extra))
            sets.push(`${stamp} = now()`);
        for (const [k, v] of Object.entries(extra)) {
            params.push(v);
            sets.push(`${k} = $${params.length}`);
        }
        const u = await c.query(`update lots set ${sets.join(', ')} where id = $1 returning *`, params);
        await c.query(`insert into lot_events (lot_id, from_state, to_state, actor_user_id, payload) values ($1, $2, $3, $4, $5)`, [lotId, lot.state, to, actor, JSON.stringify(payload)]);
        return u.rows[0];
    }
    /** Lote abierto del bloque; lo crea si no hay. Requiere el bloque bloqueado FOR UPDATE. */
    async openLotFor(c, block, polymer) {
        if (block.current_lot_id) {
            const r = await c.query(`select * from lots where id = $1 and state = 'CAPTURED_PENDING_AUDIT'`, [block.current_lot_id]);
            if (r.rows[0])
                return r.rows[0];
        }
        const r = await c.query(`insert into lots (node_id, block_id, polymer) values ($1, $2, $3) returning *`, [block.node_id, block.id, block.polymer ?? polymer]);
        const lot = r.rows[0];
        await c.query(`update node_blocks set current_lot_id = $2, updated_at = now() where id = $1`, [block.id, lot.id]);
        await c.query(`insert into lot_events (lot_id, from_state, to_state, payload) values ($1, null, 'CAPTURED_PENDING_AUDIT', $2)`, [lot.id, JSON.stringify({ event: 'OPENED', blockId: block.id })]);
        return lot;
    }
    /** Sella el lote con precinto y bloquea su bloque; la cascada pasa al siguiente nivel. */
    async seal(c, lotId, sealCode, actor, reason) {
        const lot = await this.transition(c, lotId, 'BLOCK_LOCKED_AWAITING_PICKUP', actor, { reason }, { seal_code: sealCode ?? newSealCode() });
        await c.query(`update node_blocks set locked = true, current_lot_id = null, updated_at = now() where id = $1`, [lot.block_id]);
        await c.query(`insert into node_events (node_id, block_id, type, payload) values ($1, $2, 'BLOCK_SEALED', $3)`, [lot.node_id, lot.block_id, JSON.stringify({ lotId: lot.id, sealCode: lot.seal_code, reason })]);
        return lot;
    }
    /** Encola el despacho tras confirmar la transacción. Un fallo aquí no deshace el sellado. */
    async afterSeal(lotId) {
        try {
            await this.queue.enqueue('dispatch', { lotId }, { jobId: `dispatch-${lotId}` });
        }
        catch (err) {
            this.log.error(`No se pudo encolar el despacho del lote ${lotId}: ${err.message}`);
        }
    }
    async lock(lotId, sealCode, actor) {
        const lot = await this.db.tx((c) => this.seal(c, lotId, sealCode, actor, 'MANUAL'));
        await this.afterSeal(lotId);
        return this.get(lot.id);
    }
    /** El driver escanea el precinto junto al nodo y asume la custodia. */
    async collect(lotId, b) {
        await this.db.tx(async (c) => {
            const r = await c.query(`select l.*, ST_Distance(n.location, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography) as distance_m
           from lots l join nodes n on n.id = l.node_id where l.id = $1 for update of l`, [lotId, b.lat, b.lng]);
            const lot = r.rows[0];
            if (!lot)
                throw new NotFoundException('Lote no encontrado');
            if (lot.state !== 'BLOCK_LOCKED_AWAITING_PICKUP')
                transitionLot(lot.state, 'IN_TRANSIT');
            if (!lot.seal_code || lot.seal_code !== b.sealCode)
                throw new ForbiddenException('El precinto no coincide');
            if (lot.distance_m > this.config.geofenceMeters) {
                throw new ForbiddenException(`Fuera de la geocerca del nodo (${Math.round(lot.distance_m)} m > ${this.config.geofenceMeters} m)`);
            }
            if (!lot.pickup_order_id)
                throw new ConflictException('El lote no tiene orden de recolección asignada');
            const o = await c.query(`select po.*, fv.driver_user_id as vehicle_driver from pickup_orders po
           left join fleet_vehicles fv on fv.id = po.vehicle_id where po.id = $1 for update of po`, [lot.pickup_order_id]);
            const order = o.rows[0];
            if (!['ASSIGNED', 'IN_PROGRESS'].includes(order.status))
                throw new ConflictException(`Orden en estado ${order.status}`);
            if (order.driver_user_id !== b.driverId && order.vehicle_driver !== b.driverId) {
                throw new ForbiddenException('El driver no es el asignado a la orden');
            }
            await this.transition(c, lotId, 'IN_TRANSIT', b.driverId, { sealCode: b.sealCode, distanceM: Math.round(lot.distance_m) }, { collected_by: b.driverId });
            await c.query(`update pickup_orders set status = 'IN_PROGRESS', started_at = coalesce(started_at, now()),
           driver_user_id = coalesce(driver_user_id, $2) where id = $1`, [order.id, b.driverId]);
            // El saco salió: el bloque queda vacío y vuelve a la cascada.
            await c.query(`update node_blocks set locked = false, fill_ratio = 0, updated_at = now() where id = $1 and current_lot_id is null`, [lot.block_id]);
            await c.query(`insert into node_events (node_id, block_id, type, payload) values ($1, $2, 'BLOCK_EMPTIED', $3)`, [lot.node_id, lot.block_id, JSON.stringify({ lotId, driverId: b.driverId, pickupOrderId: order.id })]);
            // La parada queda recogida cuando ya no quedan sacos sellados de ese nodo en la orden.
            await c.query(`update route_stops set status = 'COLLECTED', collected_at = now()
          where pickup_order_id = $1 and node_id = $2 and status = 'PENDING'
            and not exists (select 1 from lots where pickup_order_id = $1 and node_id = $2 and state = 'BLOCK_LOCKED_AWAITING_PICKUP')`, [order.id, lot.node_id]);
        });
        return this.get(lotId);
    }
    /**
     * Auditoría en Punto 2 (o reinspección si el lote está en disputa). Cada una queda en
     * inspections con sus fotos. Aprobado dispara la liquidación; rechazado, la reversa.
     */
    async audit(lotId, b) {
        if (b.approved && b.netWeightG === undefined)
            throw new UnprocessableEntityException('netWeightG es obligatorio al aprobar');
        const photos = [...(b.photos ?? []), ...(b.photoUrl ? [b.photoUrl] : [])].map((path) => ({ path }));
        const inspect = async (c) => {
            const cur = (await c.query(`select state from lots where id = $1`, [lotId])).rows[0];
            if (!cur)
                throw new NotFoundException('Lote no encontrado');
            const kind = cur.state === 'DISPUTED' ? 'REINSPECTION' : 'AUDIT';
            await c.query(`insert into inspections (lot_id, inspector_id, kind, approved, net_weight_g, purity, reason, offending_deposit_ids, photos)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [lotId, b.validatorId, kind, b.approved, b.netWeightG ?? null, b.purity ?? null, b.reason ?? null, b.offendingDepositIds ?? [], JSON.stringify(photos)]);
            return kind;
        };
        if (b.approved) {
            await this.db.tx(async (c) => {
                const kind = await inspect(c);
                await this.transition(c, lotId, 'AUDITED_APPROVED', b.validatorId, { netWeightG: b.netWeightG, purity: b.purity, photos, kind }, {
                    audited_net_weight_g: b.netWeightG,
                    purity: b.purity ?? null,
                    audited_by: b.validatorId,
                });
            });
            try {
                await this.queue.enqueue('settle', { lotId }, { jobId: `settle-${lotId}` });
            }
            catch (err) {
                this.log.error(`Liquidación del lote ${lotId} pendiente de reintento: ${err.message}`);
            }
            return this.get(lotId);
        }
        await this.db.tx(async (c) => {
            const kind = await inspect(c);
            const lot = await this.transition(c, lotId, 'REJECTED', b.validatorId, {
                reason: b.reason, offendingDepositIds: b.offendingDepositIds ?? [], photos, kind,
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
                const r = await c.query(`select distinct user_id from deposits where lot_id = $1 and id = any($2::uuid[]) and user_id is not null`, [lot.id, b.offendingDepositIds]);
                await this.identity.adjustTrust(c, r.rows.map((x) => x.user_id), -10, 'LOT_REJECTED_OFFENDER', lot.id);
            }
            else {
                await this.identity.adjustTrust(c, shares.map((s) => s.userId), -5, 'LOT_REJECTED_SHARED', lot.id);
            }
            await this.notifications.notify(c, shares.map((s) => s.userId), {
                kind: 'LOT_REJECTED',
                title: 'Lote rechazado en Punto 2',
                body: `El lote ${lot.seal_code ?? lot.id} no pasó la auditoría${b.reason ? `: ${b.reason}` : ''}. Su valor retenido se reversó.`,
                data: { lotId: lot.id },
            });
            const org = (await c.query(`select organization_id from nodes where id = $1`, [lot.node_id])).rows[0];
            await this.notifications.alert(c, {
                kind: 'LOT_REJECTED', lotId: lot.id, nodeId: lot.node_id, organizationId: org?.organization_id,
                message: `Lote ${lot.seal_code ?? lot.id} rechazado${b.reason ? `: ${b.reason}` : ''}`,
            });
        });
        return this.get(lotId);
    }
    /** Liquidación (split payment) idempotente. La llama la cola con reintentos. */
    async settle(lotId) {
        await this.db.tx(async (c) => {
            const r = await c.query(`select l.*, n.organization_id, o.price_per_kg_cop, o.is_platform, po.channel
           from lots l join nodes n on n.id = l.node_id join organizations o on o.id = n.organization_id
           left join pickup_orders po on po.id = l.pickup_order_id
          where l.id = $1 for update of l`, [lotId]);
            const lot = r.rows[0];
            if (!lot)
                throw new NotFoundException('Lote no encontrado');
            if (lot.state === 'SETTLED')
                return;
            if (lot.state !== 'AUDITED_APPROVED')
                transitionLot(lot.state, 'SETTLED');
            const shares = await this.shares(c, lot.id);
            const kg = Number(lot.audited_net_weight_g) / 1000;
            const ratio = lot.estimated_weight_g > 0 ? Math.min(1, lot.audited_net_weight_g / lot.estimated_weight_g) : 1;
            const driverTariff = await c.query(`select cop_per_kg from tariffs where beneficiary = 'DRIVER' and polymer is null`);
            // La flota propia la paga la empresa; el flete solo va a drivers de la red abierta.
            const payDriver = lot.collected_by && lot.channel !== 'OWN_FLEET';
            const driverFee = payDriver ? Math.round(kg * Number(driverTariff.rows[0]?.cop_per_kg ?? 0)) : 0;
            // Los nodos propios de Plastesoro no generan cuenta por cobrar a nadie.
            const orgCharge = lot.is_platform ? 0 : Math.round(kg * Number(lot.price_per_kg_cop));
            await this.ledger.release(c, {
                lotId: lot.id, shares, ratio, driverId: payDriver ? lot.collected_by : null, driverFee,
                orgId: lot.organization_id, orgCharge,
            });
            if (!lot.is_platform) {
                await this.billing.perKgCharge(c, { lotId: lot.id, organizationId: lot.organization_id, kg, amountCop: orgCharge, period: currentPeriod() });
            }
            await this.transition(c, lot.id, 'SETTLED', null, { ratio, kg, driverFee, orgCharge });
            await this.identity.adjustTrust(c, shares.map((s) => s.userId), +1, 'LOT_SETTLED', lot.id);
            for (const s of shares) {
                const amount = Math.round(s.hold * ratio);
                await this.notifications.notify(c, s.userId, {
                    kind: 'LOT_SETTLED',
                    title: 'Tu reciclaje fue aprobado',
                    body: `Se liberaron ${amount.toLocaleString('es-CO')} COP del lote ${lot.seal_code ?? lot.id}.`,
                    data: { lotId: lot.id, amountCop: amount },
                });
            }
        });
        return this.get(lotId);
    }
    /** Abre disputa; se resuelve con una reinspección (POST /lots/:id/audit sobre el lote DISPUTED). */
    async dispute(lotId, b) {
        await this.db.tx(async (c) => {
            const lot = await this.transition(c, lotId, 'DISPUTED', b.actorUserId ?? null, { reason: b.reason });
            const org = (await c.query(`select organization_id from nodes where id = $1`, [lot.node_id])).rows[0];
            await this.notifications.alert(c, {
                kind: 'LOT_DISPUTED', severity: 'WARN', lotId, nodeId: lot.node_id, organizationId: org?.organization_id,
                message: `Lote ${lot.seal_code ?? lotId} en disputa: ${b.reason}`, dedupeKey: `LOT_DISPUTED:${lotId}`,
            });
        });
        return this.get(lotId);
    }
    /** Retenido y adelantado por usuario en el lote. */
    async shares(c, lotId) {
        const r = await c.query(`select user_id, sum(value_cop)::bigint as hold, sum(advance_cop)::bigint as advance
         from deposits where lot_id = $1 and accepted and user_id is not null group by user_id order by user_id`, [lotId]);
        return r.rows.map((x) => ({ userId: x.user_id, hold: Number(x.hold), advance: Number(x.advance) }));
    }
};
LotsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        LedgerService,
        IdentityService,
        BillingService,
        QueueService,
        AppConfig,
        NotificationsService])
], LotsService);
export { LotsService };
//# sourceMappingURL=lots.service.js.map