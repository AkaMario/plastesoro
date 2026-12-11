import { Injectable, NotFoundException } from '@nestjs/common';
import { DbService, type Queryable } from '../common/db.service.js';

const USER_COLS = `id, organization_id, role, full_name, email, phone, trust_score, verified, available,
  case when last_location is null then null else json_build_object('lat', ST_Y(last_location::geometry), 'lng', ST_X(last_location::geometry)) end as last_location,
  last_seen_at, created_at`;

@Injectable()
export class IdentityService {
  constructor(private readonly db: DbService) {}

  createOrg(b: { name: string; nit?: string; pricePerKgCop?: number; usesOwnFleet?: boolean }) {
    return this.db.one(
      `insert into organizations (name, nit, price_per_kg_cop, uses_own_fleet)
       values ($1, $2, coalesce($3, 2000), coalesce($4, false)) returning *`,
      [b.name, b.nit ?? null, b.pricePerKgCop ?? null, b.usesOwnFleet ?? null],
    );
  }

  listOrgs() {
    return this.db.query(`select * from organizations order by created_at desc limit 500`);
  }

  async getOrg(id: string) {
    const o = await this.db.one(`select * from organizations where id = $1`, [id]);
    if (!o) throw new NotFoundException('Organización no encontrada');
    return o;
  }

  async updateOrg(id: string, b: { name?: string; nit?: string; pricePerKgCop?: number; usesOwnFleet?: boolean }) {
    const o = await this.db.one(
      `update organizations set name = coalesce($2, name), nit = coalesce($3, nit),
         price_per_kg_cop = coalesce($4, price_per_kg_cop), uses_own_fleet = coalesce($5, uses_own_fleet)
       where id = $1 returning *`,
      [id, b.name ?? null, b.nit ?? null, b.pricePerKgCop ?? null, b.usesOwnFleet ?? null],
    );
    if (!o) throw new NotFoundException('Organización no encontrada');
    return o;
  }

  async createUser(b: {
    role: string; fullName: string; email?: string; phone?: string; organizationId?: string;
    trustScore?: number; verified?: boolean; available?: boolean; lat?: number; lng?: number;
  }) {
    const r = await this.db.one(
      `insert into users (role, full_name, email, phone, organization_id, trust_score, verified, available, last_location)
       values ($1, $2, $3, $4, $5, coalesce($6, 50), coalesce($7, false), coalesce($8, false),
               case when $9::float8 is null then null else ST_SetSRID(ST_MakePoint($10, $9), 4326)::geography end)
       returning id`,
      [b.role, b.fullName, b.email ?? null, b.phone ?? null, b.organizationId ?? null, b.trustScore ?? null,
       b.verified ?? null, b.available ?? null, b.lat ?? null, b.lng ?? null],
    );
    return this.getUser(r.id);
  }

  listUsers(f: { role?: string; organizationId?: string }) {
    return this.db.query(
      `select ${USER_COLS} from users
        where ($1::text is null or role = $1) and ($2::uuid is null or organization_id = $2)
        order by created_at desc limit 500`,
      [f.role ?? null, f.organizationId ?? null],
    );
  }

  async getUser(id: string) {
    const u = await this.db.one(`select ${USER_COLS} from users where id = $1`, [id]);
    if (!u) throw new NotFoundException('Usuario no encontrado');
    return u;
  }

  async updateUser(id: string, b: { fullName?: string; email?: string; phone?: string; organizationId?: string; verified?: boolean; trustScore?: number; role?: string }) {
    const r = await this.db.one(
      `update users set full_name = coalesce($2, full_name), email = coalesce($3, email), phone = coalesce($4, phone),
         organization_id = coalesce($5, organization_id), verified = coalesce($6, verified),
         trust_score = coalesce($7, trust_score), role = coalesce($8, role)
       where id = $1 returning id`,
      [id, b.fullName ?? null, b.email ?? null, b.phone ?? null, b.organizationId ?? null, b.verified ?? null, b.trustScore ?? null, b.role ?? null],
    );
    if (!r) throw new NotFoundException('Usuario no encontrado');
    return this.getUser(id);
  }

  async setLocation(id: string, lat: number, lng: number) {
    const r = await this.db.one(
      `update users set last_location = ST_SetSRID(ST_MakePoint($3, $2), 4326)::geography, last_seen_at = now()
       where id = $1 returning id`,
      [id, lat, lng],
    );
    if (!r) throw new NotFoundException('Usuario no encontrado');
    return this.getUser(id);
  }

  async setAvailability(id: string, available: boolean) {
    const r = await this.db.one(`update users set available = $2, last_seen_at = now() where id = $1 returning id`, [id, available]);
    if (!r) throw new NotFoundException('Usuario no encontrado');
    return this.getUser(id);
  }

  /** Ajusta el trust score (acotado a 0..100). */
  async adjustTrust(c: Queryable, userIds: string[], delta: number) {
    if (!userIds.length) return;
    await c.query(
      `update users set trust_score = least(100, greatest(0, trust_score + $2)) where id = any($1::uuid[])`,
      [userIds, delta],
    );
  }
}
