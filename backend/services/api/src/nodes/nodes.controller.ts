import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, polymer, uuid, z } from '../common/zod.js';
import { NodesService } from './nodes.service.js';

const createSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(200),
  organizationId: uuid,
  lat,
  lng,
  zoneId: uuid.optional(),
  firmware: z.string().max(40).optional(),
  setupFeeCop: z.number().int().min(0).optional(),
  monthlyFeeCop: z.number().int().min(0).optional(),
  blocks: z
    .array(z.object({ level: z.number().int().min(1).max(4), polymer: polymer.nullable().optional(), capacityG: z.number().int().positive().optional() }))
    .min(3)
    .max(4)
    .optional(),
});

const telemetrySchema = z.object({
  batteryPct: z.number().min(0).max(100).optional(),
  reportedAt: z.iso.datetime({ offset: true }).optional(),
  blocks: z
    .array(
      z
        .object({ blockId: uuid.optional(), level: z.number().int().min(1).max(4).optional(), fillRatio: z.number().min(0).max(1), locked: z.boolean().optional() })
        .refine((b) => b.blockId || b.level, 'blockId o level'),
    )
    .min(1)
    .max(8),
});

@Controller('nodes')
export class NodesController {
  constructor(private readonly nodes: NodesService) {}

  @Post()
  @Roles('B2B_ADMIN')
  create(@Body() body: unknown) {
    return this.nodes.create(parse(createSchema, body));
  }

  @Get()
  list(@Query() q: unknown) {
    return this.nodes.list(parse(z.object({ organizationId: uuid.optional(), status: z.string().optional() }), q));
  }

  /** Se declara antes de :id para que no lo capture la ruta con parámetro. */
  @Post('qr/claim')
  @Roles('CITIZEN')
  claim(@Body() body: unknown) {
    return this.nodes.claim(parse(z.object({ token: z.string().min(10), userId: uuid }), body));
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.nodes.get(id);
  }

  @Post(':id/activate')
  @Roles('B2B_ADMIN')
  activate(@Param('id', ParseUUIDPipe) id: string) {
    return this.nodes.activate(id);
  }

  @Post(':id/status')
  @Roles('B2B_ADMIN')
  status(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']) }), body);
    return this.nodes.setStatus(id, b.status);
  }

  @Get(':id/qr')
  @Roles('SYSTEM_NODE')
  qr(@Param('id', ParseUUIDPipe) id: string) {
    return this.nodes.qr(id);
  }

  @Post(':id/telemetry')
  @Roles('SYSTEM_NODE')
  telemetry(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(telemetrySchema, body);
    return this.nodes.ingestTelemetry(
      b.blocks.map((x) => ({ nodeId: id, blockId: x.blockId, level: x.level, fillRatio: x.fillRatio, locked: x.locked, batteryPct: b.batteryPct, reportedAt: b.reportedAt })),
    );
  }

  @Post(':id/rear-door/verify')
  @Roles('SYSTEM_NODE')
  rearDoor(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.nodes.verifyRearDoor(id, parse(z.object({ token: z.string().min(10) }), body).token);
  }
}
