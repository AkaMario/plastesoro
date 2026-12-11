import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { LOT_STATES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { LotsService } from './lots.service.js';

/** Ruta de Storage (bucket privado) o URL de una foto de evidencia. */
const photoRef = z.string().min(3).max(500).regex(/^(https:\/\/|[\w-]+\/)[\w\-./:%?=&]+$/, 'ruta o URL de foto inválida').refine((s) => !s.includes('..'), 'ruta inválida');

@Controller('lots')
export class LotsController {
  constructor(
    private readonly lots: LotsService,
    private readonly access: AccessService,
  ) {}

  @Get()
  @Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR', 'DRIVER')
  list(@Query() q: unknown) {
    const f = parse(
      z.object({ state: z.enum(LOT_STATES).optional(), nodeId: uuid.optional(), pickupOrderId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }),
      q,
    );
    const driverId = this.access.isRole('DRIVER') ? this.access.actorUserId() : null;
    return this.lots.list({ ...f, organizationId: this.access.orgScope(), driverId });
  }

  @Get(':id')
  @Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR', 'DRIVER')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertLot(id);
    return this.lots.get(id);
  }

  @Get(':id/history')
  @Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR', 'DRIVER')
  async history(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertLot(id);
    return this.lots.history(id);
  }

  @Get(':id/inspections')
  @Roles('VALIDATOR_P2', 'B2B_ADMIN', 'FLEET_OPERATOR')
  async inspections(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertLot(id);
    await this.lots.get(id);
    return this.lots.inspections(id);
  }

  @Post(':id/lock')
  @Roles('SYSTEM_NODE', 'FLEET_OPERATOR', 'B2B_ADMIN')
  async lock(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ sealCode: z.string().min(4).max(80), actorUserId: uuid.optional() }), body);
    await this.access.assertLot(id);
    const actor = this.access.principal().kind === 'user' ? this.access.actorUserId() : (b.actorUserId ?? null);
    return this.lots.lock(id, b.sealCode, actor);
  }

  @Post(':id/collect')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  collect(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ driverId: uuid.optional(), sealCode: z.string().min(4).max(80), lat, lng }), body);
    return this.lots.collect(id, { ...b, driverId: this.access.acting(b.driverId, 'driverId') });
  }

  @Post(':id/audit')
  @Roles('VALIDATOR_P2')
  audit(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        validatorId: uuid.optional(),
        approved: z.boolean(),
        netWeightG: z.number().int().min(0).optional(),
        purity: z.number().min(0).max(1).optional(),
        reason: z.string().max(500).optional(),
        offendingDepositIds: z.array(uuid).max(500).optional(),
        photoUrl: z.url().optional(),
        photos: z.array(photoRef).max(20).optional(),
      }),
      body,
    );
    return this.lots.audit(id, { ...b, validatorId: this.access.acting(b.validatorId, 'validatorId') });
  }

  @Post(':id/settle')
  @Roles('VALIDATOR_P2')
  settle(@Param('id', ParseUUIDPipe) id: string) {
    return this.lots.settle(id);
  }

  @Post(':id/dispute')
  @Roles('VALIDATOR_P2', 'B2B_ADMIN')
  async dispute(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ reason: z.string().min(3).max(500), actorUserId: uuid.optional() }), body);
    await this.access.assertLot(id);
    const actor = this.access.principal().kind === 'user' ? this.access.actorUserId() : (b.actorUserId ?? null);
    return this.lots.dispute(id, { reason: b.reason, actorUserId: actor });
  }
}
