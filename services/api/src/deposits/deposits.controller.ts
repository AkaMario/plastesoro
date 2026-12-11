import { Body, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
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
  constructor(
    private readonly deposits: DepositsService,
    private readonly access: AccessService,
  ) {}

  /** Solo la caneca (HMAC por petición cuando AUTH_ENABLED=true). */
  @Post()
  @HttpCode(201)
  @Roles('SYSTEM_NODE')
  async create(@Body() body: unknown, @Res({ passthrough: true }) res: any) {
    const e = parse(depositSchema, body) as DepositEvent;
    const p = this.access.principal();
    if (p.kind === 'user' && !this.access.unrestricted()) throw new ForbiddenException('Solo las canecas registran depósitos');
    await this.access.assertNode(e.nodeId);
    const r = await this.deposits.ingest(e);
    if (r.replay) res.status(200);
    return r;
  }

  /** CITIZEN: solo los suyos. B2B/flota: los de sus nodos. Punto 2 y admin: todos. */
  @Get()
  list(@Query() q: unknown) {
    const f = parse(z.object({ userId: uuid.optional(), nodeId: uuid.optional(), lotId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
    if (this.access.unrestricted() || this.access.isRole('VALIDATOR_P2')) return this.deposits.list(f);
    const scope = this.access.orgScope();
    if (scope) return this.deposits.list({ ...f, organizationId: scope });
    return this.deposits.list({ ...f, userId: this.access.actorUserId() ?? undefined, organizationId: null });
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    const d = await this.deposits.get(id);
    if (this.access.unrestricted() || this.access.isRole('VALIDATOR_P2')) return d;
    if (d.user_id && d.user_id === this.access.actorUserId()) return d;
    await this.access.assertNode(d.node_id);
    return d;
  }
}
