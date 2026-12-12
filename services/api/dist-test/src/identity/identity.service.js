var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { AuditService } from '../common/audit.service.js';
import { DbService } from '../common/db.service.js';
const USER_COLS = `id, organization_id, role, auth_user_id, full_name, email, phone, trust_score, verified, available,
  case when last_location is null then null else json_build_object('lat', ST_Y(last_location::geometry), 'lng', ST_X(last_location::geometry)) end as last_location,
  last_seen_at, created_at`;
let IdentityService = class IdentityService {
    constructor(db, audit, access) {
        this.db = db;
        this.audit = audit;
        this.access = access;
    }
    createOrg(b) {
        return this.db.tx(async (c) => {
            const o = (await c.query(`insert into organizations (name, nit, price_per_kg_cop, uses_own_fleet)
         values ($1, $2, coalesce($3, 2000), coalesce($4, false)) returning *`, [b.name, b.nit ?? null, b.pricePerKgCop ?? null, b.usesOwnFleet ?? null])).rows[0];
            await this.audit.record(c, { action: 'organization.create', table: 'organizations', id: o.id, after: o });
            return o;
        });
    }
    listOrgs(onlyId = null) {
        return this.db.query(`select * from organizations where ($1::uuid is null or id = $1) order by created_at desc limit 500`, [onlyId]);
    }
    async getOrg(id) {
        const o = await this.db.one(`select * from organizations where id = $1`, [id]);
        if (!o)
            throw new NotFoundException('Organización no encontrada');
        return o;
    }
    async updateOrg(id, b) {
        return this.db.tx(async (c) => {
            const before = (await c.query(`select * from organizations where id = $1 for update`, [id])).rows[0];
            if (!before)
                throw new NotFoundException('Organización no encontrada');
            const o = (await c.query(`update organizations set name = coalesce($2, name), nit = coalesce($3, nit),
           price_per_kg_cop = coalesce($4, price_per_kg_cop), uses_own_fleet = coalesce($5, uses_own_fleet)
         where id = $1 returning *`, [id, b.name ?? null, b.nit ?? null, b.pricePerKgCop ?? null, b.usesOwnFleet ?? null])).rows[0];
            await this.audit.record(c, { action: 'organization.update', table: 'organizations', id, before, after: o });
            return o;
        });
    }
    async createUser(b) {
        const id = await this.db.tx(async (c) => {
            const r = (await c.query(`insert into users (role, full_name, email, phone, organization_id, trust_score, verified, available, last_location, auth_user_id)
         values ($1, $2, $3, $4, $5, coalesce($6, 50), coalesce($7, false), coalesce($8, false),
                 case when $9::float8 is null then null else ST_SetSRID(ST_MakePoint($10, $9), 4326)::geography end, $11)
         returning id, role, organization_id, verified, trust_score, auth_user_id`, [b.role, b.fullName, b.email ?? null, b.phone ?? null, b.organizationId ?? null, b.trustScore ?? null,
                b.verified ?? null, b.available ?? null, b.lat ?? null, b.lng ?? null, b.authUserId ?? null])).rows[0];
            await this.audit.record(c, { action: 'user.create', table: 'users', id: r.id, after: r });
            return r.id;
        });
        return this.getUser(id);
    }
    /**
     * Perfil del usuario de Supabase. Si no existe, crea uno CITIZEN (nunca otro rol: los roles de
     * staff los asigna un PLATFORM_ADMIN con PATCH /users/:id { authUserId, role }).
     */
    async linkAuthUser(p) {
        const existing = await this.db.one(`select id from users where auth_user_id = $1`, [p.authUserId]);
        if (existing)
            return { created: false, user: await this.getUser(existing.id) };
        if (p.email) {
            const taken = await this.db.one(`select id from users where lower(email) = lower($1)`, [p.email]);
            if (taken)
                throw new ConflictException('Ese correo ya tiene un perfil: un administrador debe vincularlo (PATCH /users/:id con authUserId)');
        }
        const name = p.fullName ?? (p.email ? p.email.split('@')[0] : 'Usuario Plastesoro');
        const user = await this.createUser({ role: 'CITIZEN', fullName: name, email: p.email ?? undefined, phone: p.phone, authUserId: p.authUserId });
        return { created: true, user };
    }
    listUsers(f) {
        return this.db.query(`select ${USER_COLS} from users
        where ($1::text is null or role = $1) and ($2::uuid is null or organization_id = $2)
        order by created_at desc limit 500`, [f.role ?? null, f.organizationId ?? null]);
    }
    async getUser(id) {
        const u = await this.db.one(`select ${USER_COLS} from users where id = $1`, [id]);
        if (!u)
            throw new NotFoundException('Usuario no encontrado');
        return u;
    }
    async updateUser(id, b) {
        await this.db.tx(async (c) => {
            const before = (await c.query(`select id, role, organization_id, verified, trust_score, auth_user_id, full_name, email, phone from users where id = $1 for update`, [id])).rows[0];
            if (!before)
                throw new NotFoundException('Usuario no encontrado');
            const after = (await c.query(`update users set full_name = coalesce($2, full_name), email = coalesce($3, email), phone = coalesce($4, phone),
           organization_id = coalesce($5, organization_id), verified = coalesce($6, verified),
           role = coalesce($7, role), auth_user_id = coalesce($8, auth_user_id)
         where id = $1
         returning id, role, organization_id, verified, trust_score, auth_user_id, full_name, email, phone`, [id, b.fullName ?? null, b.email ?? null, b.phone ?? null, b.organizationId ?? null, b.verified ?? null, b.role ?? null, b.authUserId ?? null])).rows[0];
            if (b.trustScore !== undefined && b.trustScore !== before.trust_score) {
                await this.adjustTrust(c, [id], b.trustScore - before.trust_score, 'MANUAL');
                after.trust_score = b.trustScore;
            }
            const sensitive = ['role', 'organization_id', 'verified', 'trust_score', 'auth_user_id'].some((k) => before[k] !== after[k]);
            await this.audit.record(c, { action: sensitive ? 'user.update.privileged' : 'user.update', table: 'users', id, before, after });
        });
        return this.getUser(id);
    }
    async setLocation(id, lat, lng) {
        const r = await this.db.one(`update users set last_location = ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography, last_seen_at = now()
       where id = $1 returning id`, [id, lat, lng]);
        if (!r)
            throw new NotFoundException('Usuario no encontrado');
        return this.getUser(id);
    }
    async setAvailability(id, available) {
        const r = await this.db.one(`update users set available = $2, last_seen_at = now() where id = $1 returning id`, [id, available]);
        if (!r)
            throw new NotFoundException('Usuario no encontrado');
        return this.getUser(id);
    }
    /**
     * Ajusta el trust score (acotado a 0..100) y deja cada cambio en trust_events con el delta
     * efectivo, el motivo, el lote y quién actuó. Así el score siempre es la suma del historial.
     */
    async adjustTrust(c, userIds, delta, reason, lotId = null, note) {
        const ids = [...new Set(userIds)].sort();
        if (!ids.length || delta === 0)
            return;
        await c.query(`with old as (select id, trust_score from users where id = any($1::uuid[]) order by id for update),
            upd as (update users u set trust_score = least(100, greatest(0, u.trust_score + $2))
                      from old where u.id = old.id returning u.id, u.trust_score as score, old.trust_score as prev)
       insert into trust_events (user_id, delta, score_after, reason, lot_id, actor_user_id, note)
       select id, score - prev, score, $3, $4, $5, $6 from upd where score <> prev`, [ids, delta, reason, lotId, this.access.actorUserId(), note ?? null]);
    }
    trustEvents(userId, limit = 100) {
        return this.db.query(`select * from trust_events where user_id = $1 order by id desc limit $2`, [userId, limit]);
    }
    /** Reconstruye el score desde trust_events; si difiere del guardado, lo corrige y lo audita. */
    async recomputeTrust(userId) {
        return this.db.tx(async (c) => {
            const u = (await c.query(`select trust_score from users where id = $1 for update`, [userId])).rows[0];
            if (!u)
                throw new NotFoundException('Usuario no encontrado');
            const r = (await c.query(`select coalesce(sum(delta), 0)::int as total, count(*)::int as n from trust_events where user_id = $1`, [userId])).rows[0];
            const computed = Math.max(0, Math.min(100, r.total));
            const consistent = computed === u.trust_score;
            if (!consistent) {
                await c.query(`update users set trust_score = $2 where id = $1`, [userId, computed]);
                await this.audit.record(c, { action: 'trust.recompute', table: 'users', id: userId, before: { trust_score: u.trust_score }, after: { trust_score: computed } });
            }
            return { userId, events: r.n, storedScore: u.trust_score, computedScore: computed, consistent, fixed: !consistent };
        });
    }
};
IdentityService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService,
        AuditService,
        AccessService])
], IdentityService);
export { IdentityService };
//# sourceMappingURL=identity.service.js.map