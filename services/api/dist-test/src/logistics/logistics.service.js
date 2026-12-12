var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AppConfig } from '../common/config.js';
import { DbService } from '../common/db.service.js';
import { QueueService } from '../common/queue.service.js';
import { TokensService } from '../common/tokens.service.js';
let LogisticsService = class LogisticsService {
    constructor(db, tokens, config, queue) {
        this.db = db;
        this.tokens = tokens;
        this.config = config;
        this.log = new Logger('Logística');
        queue.register('dispatch', (d) => (d?.lotId ? this.dispatchLot(d.lotId) : this.dispatchPending()));
    }
    /**
     * Batching geoespacial: toma un lote sellado y agrupa los lotes sellados sin orden de nodos a
     * ≤3 km (máximo 4 nodos). Asigna flota propia si la organización la tiene; si no, el driver
     * disponible más cercano a ≤10 km; si no hay, la orden queda PENDING en la red abierta.
     */
    async dispatchLot(lotId) {
        const orderId = await this.db.tx(async (c) => {
            await c.query('select pg_advisory_xact_lock(hashtext($1))', ['plastesoro:dispatch']);
            const a = await c.query(`select l.id, l.node_id, n.location, n.organization_id, o.uses_own_fleet
           from lots l join nodes n on n.id = l.node_id join organizations o on o.id = n.organization_id
          where l.id = $1 and l.state = 'BLOCK_LOCKED_AWAITING_PICKUP' and l.pickup_order_id is null
          for update of l`, [lotId]);
            const anchor = a.rows[0];
            if (!anchor)
                return null;
            let vehicle = null;
            if (anchor.uses_own_fleet) {
                const v = await c.query(`select * from fleet_vehicles where organization_id = $1 and active
            order by (driver_user_id is null), created_at limit 1`, [anchor.organization_id]);
                vehicle = v.rows[0] ?? null;
            }
            const ownFleet = !!vehicle;
            const cand = await c.query(`select l.id, l.node_id, ST_Distance(n.location, $1::geography) as d
           from lots l join nodes n on n.id = l.node_id
          where l.state = 'BLOCK_LOCKED_AWAITING_PICKUP' and l.pickup_order_id is null
            and ST_DWithin(n.location, $1::geography, $2)
            and ($3::uuid is null or n.organization_id = $3)
          order by d, l.locked_at
          for update of l skip locked`, [anchor.location, this.config.batchRadiusMeters, ownFleet ? anchor.organization_id : null]);
            const nodeIds = [anchor.node_id];
            for (const r of cand.rows) {
                if (!nodeIds.includes(r.node_id) && nodeIds.length < this.config.batchMaxNodes)
                    nodeIds.push(r.node_id);
            }
            const lotIds = [...new Set([anchor.id, ...cand.rows.filter((r) => nodeIds.includes(r.node_id)).map((r) => r.id)])];
            let driverId = null;
            if (ownFleet) {
                driverId = vehicle.driver_user_id ?? null;
            }
            else {
                const d = await c.query(`select id from users
            where role = 'DRIVER' and available and last_location is not null
              and ST_DWithin(last_location, $1::geography, $2)
            order by ST_Distance(last_location, $1::geography) limit 1
            for update skip locked`, [anchor.location, this.config.driverSearchRadiusMeters]);
                driverId = d.rows[0]?.id ?? null;
                // El driver asignado deja de estar disponible hasta entregar.
                if (driverId)
                    await c.query(`update users set available = false where id = $1`, [driverId]);
            }
            const status = ownFleet || driverId ? 'ASSIGNED' : 'PENDING';
            const o = await c.query(`insert into pickup_orders (status, channel, organization_id, driver_user_id, vehicle_id, node_ids, assigned_at)
         values ($1, $2, $3, $4, $5, $6, case when $1 = 'ASSIGNED' then now() end) returning id`, [status, ownFleet ? 'OWN_FLEET' : 'OPEN_NETWORK', ownFleet ? anchor.organization_id : null, driverId, vehicle?.id ?? null, nodeIds]);
            const id = o.rows[0].id;
            // Paradas en orden de cercanía al nodo ancla (la primera es el propio ancla).
            await c.query(`insert into route_stops (pickup_order_id, node_id, seq) select $1, n, s::smallint from unnest($2::uuid[]) with ordinality as x(n, s)`, [id, nodeIds]);
            await c.query(`update lots set pickup_order_id = $1 where id = any($2::uuid[])`, [id, lotIds]);
            await c.query(`insert into lot_events (lot_id, from_state, to_state, payload)
         select l, 'BLOCK_LOCKED_AWAITING_PICKUP', 'BLOCK_LOCKED_AWAITING_PICKUP', $2 from unnest($1::uuid[]) l`, [lotIds, JSON.stringify({ event: 'DISPATCHED', pickupOrderId: id, channel: ownFleet ? 'OWN_FLEET' : 'OPEN_NETWORK', driverId })]);
            return id;
        });
        if (orderId)
            this.log.log(`Orden ${orderId} creada para el lote ${lotId}`);
        return orderId ? this.getOrder(orderId) : null;
    }
    /** Despacha todos los lotes sellados que aún no tienen orden. */
    async dispatchPending() {
        const rows = await this.db.query(`select id from lots where state = 'BLOCK_LOCKED_AWAITING_PICKUP' and pickup_order_id is null order by locked_at limit 200`);
        const orders = [];
        for (const r of rows) {
            const o = await this.dispatchLot(r.id);
            if (o)
                orders.push(o);
        }
        return { orders };
    }
    async getOrder(id) {
        const o = await this.db.one(`select * from pickup_orders where id = $1`, [id]);
        if (!o)
            throw new NotFoundException('Orden no encontrada');
        const lots = await this.db.query(`select l.id, l.state, l.seal_code, l.polymer, l.estimated_weight_g, l.node_id, n.code as node_code,
              ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng
         from lots l join nodes n on n.id = l.node_id where l.pickup_order_id = $1 order by n.code`, [id]);
        const stops = await this.db.query(`select s.id, s.seq, s.node_id, n.code as node_code, n.name as node_name, s.status, s.collected_at,
              ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng
         from route_stops s join nodes n on n.id = s.node_id where s.pickup_order_id = $1 order by s.seq`, [id]);
        return { ...o, stops, lots };
    }
    /** driverScope: órdenes del driver más las PENDING de la red abierta. orgScope: de su flota o sus nodos. */
    listOrders(f) {
        return this.db.query(`select po.* from pickup_orders po left join fleet_vehicles fv on fv.id = po.vehicle_id
        where ($1::text is null or po.status = $1) and ($2::uuid is null or po.driver_user_id = $2)
          and ($3::uuid is null or po.driver_user_id = $3 or fv.driver_user_id = $3
               or (po.status = 'PENDING' and po.organization_id is null))
          and ($4::uuid is null or po.organization_id = $4
               or exists (select 1 from nodes n where n.id = any(po.node_ids) and n.organization_id = $4))
        order by po.created_at desc limit 200`, [f.status ?? null, f.driverId ?? null, f.driverScope ?? null, f.orgScope ?? null]);
    }
    /** El driver toma una orden PENDING o confirma la que se le asignó. */
    async accept(orderId, driverId) {
        await this.db.tx(async (c) => {
            const o = (await c.query(`select po.*, fv.driver_user_id as vehicle_driver from pickup_orders po
           left join fleet_vehicles fv on fv.id = po.vehicle_id where po.id = $1 for update of po`, [orderId])).rows[0];
            if (!o)
                throw new NotFoundException('Orden no encontrada');
            const d = (await c.query(`select role from users where id = $1`, [driverId])).rows[0];
            if (!d || !['DRIVER', 'FLEET_OPERATOR'].includes(d.role))
                throw new ForbiddenException('El usuario no es driver');
            if (o.status === 'PENDING') {
                await c.query(`update pickup_orders set status = 'ASSIGNED', driver_user_id = $2, assigned_at = now(), accepted_at = now() where id = $1`, [orderId, driverId]);
                await c.query(`update users set available = false where id = $1`, [driverId]);
            }
            else if (o.status === 'ASSIGNED' && (o.driver_user_id === driverId || o.vehicle_driver === driverId)) {
                await c.query(`update pickup_orders set accepted_at = coalesce(accepted_at, now()), driver_user_id = $2 where id = $1`, [orderId, driverId]);
            }
            else {
                throw new ConflictException(`La orden está ${o.status} y no se puede aceptar`);
            }
        });
        return this.getOrder(orderId);
    }
    /** Token firmado (TTL 120 s) para abrir la puerta trasera: orden + driver + geocerca. */
    async rearDoorToken(orderId, b) {
        const o = await this.db.one(`select po.*, fv.driver_user_id as vehicle_driver from pickup_orders po
         left join fleet_vehicles fv on fv.id = po.vehicle_id where po.id = $1`, [orderId]);
        if (!o)
            throw new NotFoundException('Orden no encontrada');
        if (!['ASSIGNED', 'IN_PROGRESS'].includes(o.status))
            throw new ConflictException(`Orden en estado ${o.status}`);
        if (o.driver_user_id !== b.driverId && o.vehicle_driver !== b.driverId)
            throw new ForbiddenException('El driver no es el asignado a la orden');
        if (!o.node_ids.includes(b.nodeId))
            throw new ForbiddenException('El nodo no hace parte de la orden');
        const n = await this.db.one(`select ST_Distance(location, ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography) as d from nodes where id = $1`, [b.nodeId, b.lat, b.lng]);
        if (!n || n.d > this.config.geofenceMeters) {
            throw new ForbiddenException(`Fuera de la geocerca del nodo (${Math.round(n?.d ?? -1)} m > ${this.config.geofenceMeters} m)`);
        }
        const t = this.tokens.sign('rear-door', { nodeId: b.nodeId, orderId, driverId: b.driverId }, this.config.rearDoorTtlSeconds);
        return { token: t.token, expiresAt: t.expiresAt, ttlSeconds: this.config.rearDoorTtlSeconds };
    }
    /** Entrega en Punto 2: todos los lotes de la orden deben ir en tránsito (o ya auditados). */
    async deliver(orderId, driverId) {
        await this.db.tx(async (c) => {
            const o = (await c.query(`select po.*, fv.driver_user_id as vehicle_driver from pickup_orders po
           left join fleet_vehicles fv on fv.id = po.vehicle_id where po.id = $1 for update of po`, [orderId])).rows[0];
            if (!o)
                throw new NotFoundException('Orden no encontrada');
            if (o.driver_user_id !== driverId && o.vehicle_driver !== driverId)
                throw new ForbiddenException('El driver no es el asignado a la orden');
            if (o.status !== 'IN_PROGRESS')
                throw new ConflictException(`La orden está ${o.status}; debe estar IN_PROGRESS`);
            const pend = await c.query(`select count(*)::int as n from lots where pickup_order_id = $1 and state = 'BLOCK_LOCKED_AWAITING_PICKUP'`, [orderId]);
            if (pend.rows[0].n > 0)
                throw new ConflictException(`Faltan ${pend.rows[0].n} lote(s) por recoger`);
            await c.query(`update pickup_orders set status = 'DELIVERED', delivered_at = now() where id = $1`, [orderId]);
            await c.query(`update users set available = true where id = $1 and role = 'DRIVER'`, [driverId]);
        });
        return this.getOrder(orderId);
    }
    /** Cancela una orden sin recoger; sus lotes vuelven a quedar listos para despacho. */
    async cancel(orderId) {
        await this.db.tx(async (c) => {
            const o = (await c.query(`select * from pickup_orders where id = $1 for update`, [orderId])).rows[0];
            if (!o)
                throw new NotFoundException('Orden no encontrada');
            if (!['PENDING', 'ASSIGNED'].includes(o.status))
                throw new ConflictException(`La orden está ${o.status}`);
            await c.query(`update pickup_orders set status = 'CANCELLED', cancelled_at = now() where id = $1`, [orderId]);
            await c.query(`update lots set pickup_order_id = null where pickup_order_id = $1 and state = 'BLOCK_LOCKED_AWAITING_PICKUP'`, [orderId]);
            await c.query(`update route_stops set status = 'CANCELLED' where pickup_order_id = $1 and status = 'PENDING'`, [orderId]);
            if (o.driver_user_id)
                await c.query(`update users set available = true where id = $1 and role = 'DRIVER'`, [o.driver_user_id]);
        });
        return this.getOrder(orderId);
    }
    // ───────────── Flota propia ─────────────
    createVehicle(b) {
        return this.db.one(`insert into fleet_vehicles (organization_id, plate, kind, capacity_kg, driver_user_id)
       values ($1, upper($2), coalesce($3, 'MOTOCARRO'), coalesce($4, 300), $5) returning *`, [b.organizationId, b.plate, b.kind ?? null, b.capacityKg ?? null, b.driverUserId ?? null]);
    }
    async vehicle(id) {
        const v = await this.db.one(`select * from fleet_vehicles where id = $1`, [id]);
        if (!v)
            throw new NotFoundException('Vehículo no encontrado');
        return v;
    }
    listVehicles(organizationId) {
        return this.db.query(`select * from fleet_vehicles where ($1::uuid is null or organization_id = $1) order by created_at desc`, [organizationId ?? null]);
    }
    async updateVehicle(id, b) {
        const v = await this.db.one(`update fleet_vehicles set active = coalesce($2, active),
         driver_user_id = case when $3 then $4::uuid else driver_user_id end,
         capacity_kg = coalesce($5, capacity_kg)
       where id = $1 returning *`, [id, b.active ?? null, b.driverUserId !== undefined, b.driverUserId ?? null, b.capacityKg ?? null]);
        if (!v)
            throw new NotFoundException('Vehículo no encontrado');
        return v;
    }
};
LogisticsService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        TokensService,
        AppConfig,
        QueueService])
], LogisticsService);
export { LogisticsService };
//# sourceMappingURL=logistics.service.js.map