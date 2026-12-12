import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { NODE_EVENT_TYPES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { NodeAccess, Roles } from '../common/roles.js';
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

const updateSchema = z
  .object({
    name: z.string().min(2).max(200).optional(),
    lat: lat.optional(),
    lng: lng.optional(),
    zoneId: uuid.optional(),
    reason: z.string().min(3).max(500).optional(),
  })
  .refine((b) => (b.lat === undefined) === (b.lng === undefined), 'lat y lng van juntas')
  .refine((b) => b.name !== undefined || b.lat !== undefined || b.zoneId !== undefined, 'Nada que cambiar: envía name, lat/lng o zoneId');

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
  constructor(
    private readonly nodes: NodesService,
    private readonly access: AccessService,
  ) {}

  @Post()
  @Roles('B2B_ADMIN')
  create(@Body() body: unknown) {
    const b = parse(createSchema, body);
    this.access.assertOrg(b.organizationId);
    return this.nodes.create(b);
  }

  /** Mapa de garitas: cualquier persona autenticada (sin datos sensibles). */
  @Get()
  list(@Query() q: unknown) {
    return this.nodes.list(parse(z.object({ organizationId: uuid.optional(), status: z.string().optional() }), q));
  }

  /** Se declara antes de :id para que no lo capture la ruta con parámetro. */
  @Post('qr/claim')
  @Roles('CITIZEN')
  claim(@Body() body: unknown) {
    const b = parse(z.object({ token: z.string().min(10), userId: uuid.optional() }), body);
    return this.nodes.claim({ token: b.token, userId: this.access.acting(b.userId) });
  }

  @Post('maintenance/:maintenanceId/close')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  async closeMaintenance(@Param('maintenanceId', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertNode(await this.nodes.maintenanceNode(id));
    const b = parse(z.object({ resolution: z.string().min(3).max(1000), reactivate: z.boolean().optional() }), body);
    return this.nodes.closeMaintenance(id, { ...b, actorUserId: this.access.actorUserId() });
  }

  @Get(':id')
  @NodeAccess()
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.nodes.get(id);
  }

  /** Renombrar o mover la garita (recalcula la zona). Queda en la bitácora de administración. */
  @Patch(':id')
  @Roles('B2B_ADMIN')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(updateSchema, body);
    await this.access.assertNode(id);
    return this.nodes.update(id, b);
  }

  @Post(':id/activate')
  @Roles('B2B_ADMIN')
  async activate(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertNode(id);
    return this.nodes.activate(id);
  }

  @Post(':id/status')
  @Roles('B2B_ADMIN')
  async status(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ status: z.enum(['ACTIVE', 'MAINTENANCE', 'INACTIVE']) }), body);
    await this.access.assertNode(id);
    return this.nodes.setStatus(id, b.status);
  }

  @Get(':id/events')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  @NodeAccess()
  async events(@Param('id', ParseUUIDPipe) id: string, @Query() q: unknown) {
    if (!this.access.isRole('VALIDATOR_P2')) await this.access.assertNode(id);
    const f = parse(z.object({ type: z.enum(NODE_EVENT_TYPES).optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
    return this.nodes.events(id, f);
  }

  @Get(':id/maintenance')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  async listMaintenance(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertNode(id);
    return this.nodes.maintenance(id);
  }

  @Post(':id/maintenance')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  async openMaintenance(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertNode(id);
    const b = parse(
      z.object({
        kind: z.enum(['PREVENTIVO', 'CORRECTIVO', 'BATERIA', 'SENSOR', 'LIMPIEZA', 'OTRO']),
        description: z.string().min(3).max(1000),
        setMaintenanceStatus: z.boolean().optional(),
      }),
      body,
    );
    return this.nodes.openMaintenance(id, { ...b, actorUserId: this.access.actorUserId() });
  }

  @Get(':id/qr')
  @Roles('SYSTEM_NODE')
  async qr(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertNode(id);
    return this.nodes.qr(id);
  }

  @Post(':id/telemetry')
  @Roles('SYSTEM_NODE')
  async telemetry(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertNode(id);
    const b = parse(telemetrySchema, body);
    return this.nodes.ingestTelemetry(
      b.blocks.map((x) => ({ nodeId: id, blockId: x.blockId, level: x.level, fillRatio: x.fillRatio, locked: x.locked, batteryPct: b.batteryPct, reportedAt: b.reportedAt })),
    );
  }

  @Post(':id/rear-door/verify')
  @Roles('SYSTEM_NODE')
  async rearDoor(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertNode(id);
    return this.nodes.verifyRearDoor(id, parse(z.object({ token: z.string().min(10) }), body).token);
  }
}
