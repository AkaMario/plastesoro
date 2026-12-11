import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ROLES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { AllowUnlinked, Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { IdentityService } from './identity.service.js';

const orgSchema = z.object({
  name: z.string().min(2).max(200),
  nit: z.string().max(40).optional(),
  pricePerKgCop: z.number().int().min(0).optional(),
  usesOwnFleet: z.boolean().optional(),
});
const userSchema = z.object({
  role: z.enum(ROLES),
  fullName: z.string().min(2).max(200),
  email: z.email().optional(),
  phone: z.string().max(40).optional(),
  organizationId: uuid.optional(),
  authUserId: uuid.optional(),
  trustScore: z.number().int().min(0).max(100).optional(),
  verified: z.boolean().optional(),
  available: z.boolean().optional(),
  lat: lat.optional(),
  lng: lng.optional(),
});

const PRIVILEGED = ['role', 'organizationId', 'trustScore', 'verified', 'authUserId'] as const;

@Controller()
export class IdentityController {
  constructor(
    private readonly identity: IdentityService,
    private readonly access: AccessService,
  ) {}

  // ───────────── Auth (Supabase) ─────────────

  @Get('auth/me')
  @AllowUnlinked()
  async me() {
    const p = this.access.principal();
    if (p.kind !== 'user') return { authEnabled: false, linked: false, user: null };
    return {
      authEnabled: true,
      authUserId: p.authUserId,
      email: p.email,
      linked: !!p.userId,
      user: p.userId ? await this.identity.getUser(p.userId) : null,
    };
  }

  @Post('auth/link')
  @AllowUnlinked()
  link(@Body() body: unknown) {
    const p = this.access.principal();
    if (p.kind !== 'user') throw new ForbiddenException('POST /auth/link requiere AUTH_ENABLED=true y un token de Supabase');
    const b = parse(z.object({ fullName: z.string().min(2).max(200).optional(), phone: z.string().max(40).optional() }), body ?? {});
    const meta = (p.claims.user_metadata ?? {}) as Record<string, unknown>;
    const fullName = b.fullName ?? (typeof meta.full_name === 'string' ? meta.full_name : typeof meta.name === 'string' ? meta.name : undefined);
    return this.identity.linkAuthUser({ authUserId: p.authUserId, email: p.email, fullName, phone: b.phone });
  }

  // ───────────── Organizaciones ─────────────

  @Post('organizations')
  @Roles('PLATFORM_ADMIN')
  createOrg(@Body() body: unknown) {
    return this.identity.createOrg(parse(orgSchema, body));
  }

  @Get('organizations')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  listOrgs() {
    return this.identity.listOrgs(this.access.orgScope());
  }

  @Get('organizations/:id')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  getOrg(@Param('id', ParseUUIDPipe) id: string) {
    if (!this.access.isRole('VALIDATOR_P2')) this.access.assertOrg(id);
    return this.identity.getOrg(id);
  }

  @Patch('organizations/:id')
  @Roles('B2B_ADMIN')
  updateOrg(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    this.access.assertOrg(id);
    const b = parse(orgSchema.partial(), body);
    // El precio por kg lo pacta la plataforma con el cliente: no lo cambia el propio cliente.
    if (b.pricePerKgCop !== undefined && !this.access.unrestricted()) throw new ForbiddenException('Solo PLATFORM_ADMIN cambia el precio por kg');
    return this.identity.updateOrg(id, b);
  }

  // ───────────── Usuarios ─────────────

  @Post('users')
  @Roles('B2B_ADMIN')
  createUser(@Body() body: unknown) {
    const b = parse(userSchema, body);
    if (!this.access.unrestricted()) {
      // Un B2B_ADMIN solo crea personal de su propia organización.
      if (!['DRIVER', 'FLEET_OPERATOR'].includes(b.role)) throw new ForbiddenException('B2B_ADMIN solo crea DRIVER o FLEET_OPERATOR');
      if (b.trustScore !== undefined || b.verified !== undefined) throw new ForbiddenException('trustScore y verified solo los fija PLATFORM_ADMIN');
      b.organizationId = this.access.orgScope() ?? undefined;
    }
    return this.identity.createUser(b);
  }

  @Get('users')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  listUsers(@Query() q: unknown) {
    const f = parse(z.object({ role: z.enum(ROLES).optional(), organizationId: uuid.optional() }), q);
    const scope = this.access.orgScope();
    return this.identity.listUsers(scope ? { ...f, organizationId: scope } : f);
  }

  @Get('users/:id')
  async getUser(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser(id, { orgStaff: true });
    return this.identity.getUser(id);
  }

  @Patch('users/:id')
  async updateUser(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(userSchema.omit({ lat: true, lng: true, available: true }).partial(), body);
    await this.access.assertUser(id);
    // Rol, organización, trust, verificación y vínculo de auth: solo PLATFORM_ADMIN (y quedan en admin_actions).
    if (!this.access.unrestricted() && PRIVILEGED.some((k) => b[k] !== undefined)) {
      throw new ForbiddenException(`Solo PLATFORM_ADMIN cambia ${PRIVILEGED.join(', ')}`);
    }
    return this.identity.updateUser(id, b);
  }

  @Patch('users/:id/location')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  async location(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertUser(id);
    const b = parse(z.object({ lat, lng }), body);
    return this.identity.setLocation(id, b.lat, b.lng);
  }

  @Patch('users/:id/availability')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  async availability(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertUser(id);
    return this.identity.setAvailability(id, parse(z.object({ available: z.boolean() }), body).available);
  }

  // ───────────── Trust score ─────────────

  @Get('users/:id/trust-events')
  async trustEvents(@Param('id', ParseUUIDPipe) id: string, @Query('limit') limit?: string) {
    await this.access.assertUser(id);
    return this.identity.trustEvents(id, Math.min(500, Number(limit) || 100));
  }

  @Post('users/:id/trust/recompute')
  @Roles('PLATFORM_ADMIN')
  recomputeTrust(@Param('id', ParseUUIDPipe) id: string) {
    return this.identity.recomputeTrust(id);
  }
}
