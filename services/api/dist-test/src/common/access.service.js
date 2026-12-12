var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { DbService } from './db.service.js';
import { currentPrincipal } from './request-context.js';
const ORG_STAFF = ['B2B_ADMIN', 'FLEET_OPERATOR'];
/**
 * Reglas de dueño del recurso. Con AUTH_ENABLED=false (principal "open") todo pasa.
 *  - CITIZEN: solo sus datos.
 *  - DRIVER: solo sus órdenes y sus datos.
 *  - B2B_ADMIN / FLEET_OPERATOR: solo su organización.
 *  - VALIDATOR_P2: lotes, inspecciones y depósitos (lectura) de todos.
 *  - PLATFORM_ADMIN: todo.
 */
let AccessService = class AccessService {
    constructor(db) {
        this.db = db;
    }
    principal() {
        return currentPrincipal() ?? { kind: 'open' };
    }
    /** true si no hay restricciones: auth apagada, proceso interno o PLATFORM_ADMIN. */
    unrestricted() {
        const p = this.principal();
        return p.kind === 'open' || (p.kind === 'user' && p.role === 'PLATFORM_ADMIN');
    }
    user() {
        const p = this.principal();
        return p.kind === 'user' ? p : null;
    }
    role() {
        return this.user()?.role ?? null;
    }
    /** Usuario que actúa (para auditoría). */
    actorUserId() {
        return this.user()?.userId ?? null;
    }
    actorLabel() {
        const p = currentPrincipal();
        if (!p)
            return 'system';
        if (p.kind === 'open')
            return 'auth-disabled';
        if (p.kind === 'node')
            return `node:${p.nodeId}`;
        if (p.kind === 'user')
            return p.userId ? `user:${p.userId}` : `auth:${p.authUserId}`;
        return 'anonymous';
    }
    /**
     * Usuario sobre el que actúa una operación "en nombre propio" (driverId, validatorId...).
     * Auth apagada: el del cuerpo (obligatorio). Auth activa: el del token; si el cuerpo trae
     * otro distinto solo lo acepta para PLATFORM_ADMIN.
     */
    acting(bodyId, field = 'userId') {
        const p = this.principal();
        if (p.kind === 'user' && p.userId) {
            if (bodyId && bodyId !== p.userId && p.role !== 'PLATFORM_ADMIN')
                throw new ForbiddenException(`${field} debe ser tu propio usuario`);
            return bodyId ?? p.userId;
        }
        if (!bodyId)
            throw new UnprocessableEntityException(`${field} es obligatorio`);
        return bodyId;
    }
    /** Organización a la que se restringen las consultas (null = sin restricción). */
    orgScope() {
        if (this.unrestricted())
            return null;
        const u = this.user();
        if (u && ORG_STAFF.includes(u.role ?? '')) {
            if (!u.organizationId)
                throw new ForbiddenException('Tu usuario no tiene organización');
            return u.organizationId;
        }
        return null;
    }
    isRole(...roles) {
        return roles.includes(this.role() ?? '');
    }
    /** El usuario mismo; opcionalmente también el personal de su organización. */
    async assertUser(userId, opts = {}) {
        if (this.unrestricted())
            return;
        const u = this.user();
        if (u?.userId === userId)
            return;
        if (opts.orgStaff && u && ORG_STAFF.includes(u.role ?? '') && u.organizationId) {
            const t = await this.db.one(`select organization_id from users where id = $1`, [userId]);
            if (t && t.organization_id === u.organizationId)
                return;
        }
        throw new ForbiddenException('No puedes ver ni modificar datos de otro usuario');
    }
    assertOrg(orgId) {
        if (this.unrestricted())
            return;
        const u = this.user();
        if (u && ORG_STAFF.includes(u.role ?? '') && orgId && u.organizationId === orgId)
            return;
        throw new ForbiddenException('Recurso de otra organización');
    }
    async assertNode(nodeId) {
        const p = this.principal();
        if (p.kind === 'node') {
            if (p.nodeId !== nodeId)
                throw new ForbiddenException('La firma es de otra caneca');
            return;
        }
        if (this.unrestricted())
            return;
        const n = await this.db.one(`select organization_id from nodes where id = $1`, [nodeId]);
        if (!n)
            throw new NotFoundException('Nodo no encontrado');
        this.assertOrg(n.organization_id);
    }
    /** Lectura de un lote: Punto 2, la organización dueña del nodo o el driver de su orden. */
    async assertLot(lotId) {
        if (this.unrestricted() || this.isRole('VALIDATOR_P2'))
            return;
        const p = this.principal();
        const l = await this.db.one(`select l.node_id, n.organization_id, po.driver_user_id, fv.driver_user_id as vehicle_driver
         from lots l join nodes n on n.id = l.node_id
         left join pickup_orders po on po.id = l.pickup_order_id
         left join fleet_vehicles fv on fv.id = po.vehicle_id where l.id = $1`, [lotId]);
        if (!l)
            throw new NotFoundException('Lote no encontrado');
        if (p.kind === 'node' && p.nodeId === l.node_id)
            return;
        const u = this.user();
        if (u && this.isRole('DRIVER') && (l.driver_user_id === u.userId || l.vehicle_driver === u.userId))
            return;
        this.assertOrg(l.organization_id);
    }
    /** Orden de recolección: su driver, la organización de su flota o la dueña de sus nodos. */
    async assertOrder(orderId, opts = {}) {
        if (this.unrestricted())
            return;
        const o = await this.db.one(`select po.driver_user_id, po.status, po.organization_id, fv.driver_user_id as vehicle_driver,
              (select array_agg(distinct n.organization_id) from nodes n where n.id = any(po.node_ids)) as node_orgs
         from pickup_orders po left join fleet_vehicles fv on fv.id = po.vehicle_id where po.id = $1`, [orderId]);
        if (!o)
            throw new NotFoundException('Orden no encontrada');
        const u = this.user();
        if (u && this.isRole('DRIVER')) {
            if (o.driver_user_id === u.userId || o.vehicle_driver === u.userId)
                return;
            // Una orden PENDING de la red abierta la puede ver y tomar cualquier driver.
            if (o.status === 'PENDING' && !o.organization_id)
                return;
            throw new ForbiddenException('La orden no es tuya');
        }
        if (opts.driverOnly && !this.isRole('FLEET_OPERATOR'))
            throw new ForbiddenException('Solo el driver de la orden');
        if (u && u.organizationId && (o.organization_id === u.organizationId || (o.node_orgs ?? []).includes(u.organizationId)) && this.isRole('B2B_ADMIN', 'FLEET_OPERATOR'))
            return;
        throw new ForbiddenException('Orden de otra organización');
    }
    requireAdmin() {
        if (!this.unrestricted())
            throw new ForbiddenException('Solo PLATFORM_ADMIN');
    }
};
AccessService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService])
], AccessService);
export { AccessService };
//# sourceMappingURL=access.service.js.map