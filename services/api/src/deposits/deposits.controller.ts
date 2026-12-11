import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { POLYMERS, type DepositEvent } from '@plastesoro/contracts';
import { Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { DepositsService } from './deposits.service.js';

export const depositSchema = z.object({
  idempotencyKey: z.string().min(8).max(200),
  nodeId: uuid,
  blockId: uuid.optional(),
  userId: uuid.optional(),
  accepted: z.boolean(),
  polymer: z.enum(POLYMERS).optional(),
  weightGrams: z.number().int().positive().max(50000).optional(),
  photoUrl: z.url().optional(),
  rejectionReason: z.string().max(200).optional(),
  capturedAt: z.iso.datetime({ offset: true }),
  signature: z.string().regex(/^[0-9a-f]{64}$/i).optional(),
});

@Controller('deposits')
export class DepositsController {
  constructor(private readonly deposits: DepositsService) {}

  @Post()
  @HttpCode(201)
  @Roles('SYSTEM_NODE')
  async create(@Body() body: unknown, @Res({ passthrough: true }) res: any) {
    const e = parse(depositSchema, body) as DepositEvent;
    const r = await this.deposits.ingest(e);
    if (r.replay) res.status(200);
    return r;
  }

  @Get()
  list(@Query() q: unknown) {
    return this.deposits.list(
      parse(z.object({ userId: uuid.optional(), nodeId: uuid.optional(), lotId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q),
    );
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.deposits.get(id);
  }
}
