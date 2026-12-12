var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException } from '@nestjs/common';
import { DbService } from '../common/db.service.js';
import { QueueService } from '../common/queue.service.js';
import { currentPeriod, previousPeriod } from '../common/zod.js';
let BillingService = class BillingService {
    constructor(db, queue) {
        this.db = db;
        queue.register('billing-monthly', (d) => this.runMonthly(d?.period ?? previousPeriod()));
    }
    /** Cargo único de instalación al activar un nodo (idempotente). */
    async setupCharge(c, nodeId) {
        await c.query(`insert into billing_charges (organization_id, node_id, kind, period, amount_cop)
       select n.organization_id, n.id, 'SETUP', $2, n.setup_fee_cop
         from nodes n join organizations o on o.id = n.organization_id
        where n.id = $1 and not o.is_platform
       on conflict do nothing`, [nodeId, currentPeriod()]);
    }
    /** Cargo por kg auditado al liquidar un lote (idempotente por lote). */
    async perKgCharge(c, p) {
        await c.query(`insert into billing_charges (organization_id, lot_id, kind, period, quantity_kg, amount_cop)
       values ($1, $2, 'PER_KG', $3, $4, $5) on conflict do nothing`, [p.organizationId, p.lotId, p.period, p.kg, p.amountCop]);
    }
    /** Corrida mensual: un cargo MONTHLY por nodo activo en el periodo. Repetible sin duplicar. */
    async runMonthly(period) {
        const rows = await this.db.query(`insert into billing_charges (organization_id, node_id, kind, period, amount_cop)
       select n.organization_id, n.id, 'MONTHLY', $1, n.monthly_fee_cop
         from nodes n join organizations o on o.id = n.organization_id
        where n.status = 'ACTIVE' and not o.is_platform
          and n.activated_at < (to_date($1 || '-01', 'YYYY-MM-DD') + interval '1 month') at time zone 'America/Bogota'
       on conflict do nothing
       returning id`, [period]);
        return { period, created: rows.length };
    }
    async summary(organizationId, period) {
        const org = await this.db.one(`select id, name, nit from organizations where id = $1`, [organizationId]);
        if (!org)
            throw new NotFoundException('Organización no encontrada');
        const byKind = await this.db.query(`select kind, count(*)::int as charges, coalesce(sum(amount_cop), 0)::bigint as amount_cop,
              coalesce(sum(quantity_kg), 0)::float8 as quantity_kg
         from billing_charges where organization_id = $1 and period = $2 group by kind order by kind`, [organizationId, period]);
        const charges = await this.db.query(`select * from billing_charges where organization_id = $1 and period = $2 order by created_at`, [organizationId, period]);
        return { organization: org, period, totalCop: byKind.reduce((s, r) => s + Number(r.amount_cop), 0), byKind, charges };
    }
};
BillingService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        QueueService])
], BillingService);
export { BillingService };
//# sourceMappingURL=billing.service.js.map