import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { AuditService } from '../common/audit.service.js';
import { Public, Roles } from '../common/roles.js';
import { lat, lng, parse, z } from '../common/zod.js';
import { GeoService } from './geo.service.js';

@Controller('geo')
export class GeoController {
  constructor(
    private readonly geo: GeoService,
    private readonly audit: AuditService,
  ) {}

  @Post('zones')
  @Roles('PLATFORM_ADMIN')
  async createZone(@Body() body: unknown) {
    const b = parse(
      z.object({
        name: z.string().min(2).max(120),
        kind: z.enum(['ESTABLECIMIENTO', 'PLAYA', 'CANO']),
        multiplier: z.number().positive().max(10).optional(),
        area: z.object({ type: z.enum(['Polygon', 'MultiPolygon']), coordinates: z.array(z.any()).min(1) }),
      }),
      body,
    );
    const zone = await this.geo.createZone(b);
    await this.audit.record(null, { action: 'zone.create', table: 'zones', id: zone?.id, after: { name: b.name, kind: b.kind, multiplier: b.multiplier } });
    return zone;
  }

  @Get('zones')
  @Public()
  zones() {
    return this.geo.zones();
  }

  @Get('nodes/nearby')
  @Public()
  nearby(@Query() q: unknown) {
    const b = parse(
      z.object({ lat, lng, radiusM: z.coerce.number().min(50).max(50000).default(2000), limit: z.coerce.number().int().min(1).max(100).default(20) }),
      q,
    );
    return this.geo.nearby(b.lat, b.lng, b.radiusM, b.limit);
  }

  @Get('heatmap')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  heatmap(@Query() q: unknown) {
    const b = parse(z.object({ cell: z.coerce.number().min(0.0005).max(1).default(0.005), days: z.coerce.number().int().min(1).max(365).default(30) }), q);
    return this.geo.heatmap(b.cell, b.days);
  }

  @Get('zones/performance')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  performance(@Query() q: unknown) {
    return this.geo.zonePerformance(parse(z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }), q).days);
  }

  @Get('nodes/low-activity')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  lowActivity(@Query() q: unknown) {
    const b = parse(z.object({ days: z.coerce.number().int().min(1).max(365).default(30), maxDeposits: z.coerce.number().int().min(1).default(5) }), q);
    return this.geo.lowActivity(b.days, b.maxDeposits);
  }
}
