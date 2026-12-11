import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { LOT_STATES } from '@plastesoro/contracts';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { LotsService } from './lots.service.js';

@Controller('lots')
export class LotsController {
  constructor(private readonly lots: LotsService) {}

  @Get()
  list(@Query() q: unknown) {
    const f = parse(
      z.object({ state: z.enum(LOT_STATES).optional(), nodeId: uuid.optional(), pickupOrderId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }),
      q,
    );
    return this.lots.list(f);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.lots.get(id);
  }

  @Get(':id/history')
  history(@Param('id', ParseUUIDPipe) id: string) {
    return this.lots.history(id);
  }

  @Post(':id/lock')
  @Roles('SYSTEM_NODE', 'FLEET_OPERATOR', 'B2B_ADMIN')
  lock(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ sealCode: z.string().min(4).max(80), actorUserId: uuid.optional() }), body);
    return this.lots.lock(id, b.sealCode, b.actorUserId ?? null);
  }

  @Post(':id/collect')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  collect(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.lots.collect(id, parse(z.object({ driverId: uuid, sealCode: z.string().min(4).max(80), lat, lng }), body));
  }

  @Post(':id/audit')
  @Roles('VALIDATOR_P2')
  audit(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(
      z.object({
        validatorId: uuid,
        approved: z.boolean(),
        netWeightG: z.number().int().min(0).optional(),
        purity: z.number().min(0).max(1).optional(),
        reason: z.string().max(500).optional(),
        offendingDepositIds: z.array(uuid).max(500).optional(),
        photoUrl: z.url().optional(),
      }),
      body,
    );
    return this.lots.audit(id, b);
  }

  @Post(':id/settle')
  @Roles('VALIDATOR_P2', 'B2B_ADMIN')
  settle(@Param('id', ParseUUIDPipe) id: string) {
    return this.lots.settle(id);
  }

  @Post(':id/dispute')
  dispute(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.lots.dispute(id, parse(z.object({ reason: z.string().min(3).max(500), actorUserId: uuid.optional() }), body));
  }
}
