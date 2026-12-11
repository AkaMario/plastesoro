import { Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res } from '@nestjs/common';
import { PAYOUT_METHOD_TYPES, PAYOUT_STATUSES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { AppConfig } from '../common/config.js';
import { Public, Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { PayoutsService } from './payouts.service.js';

@Controller()
export class PayoutsController {
  constructor(
    private readonly payouts: PayoutsService,
    private readonly access: AccessService,
    private readonly config: AppConfig,
  ) {}

  @Post('users/:id/payout-methods')
  @Roles('CITIZEN', 'DRIVER')
  async addMethod(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertUser(id);
    const b = parse(
      z.object({
        type: z.enum(PAYOUT_METHOD_TYPES),
        holderName: z.string().min(3).max(200),
        destination: z.string().min(3).max(64),
        bankCode: z.string().min(1).max(64).optional(),
        accountType: z.enum(['AHORROS', 'CORRIENTE']).optional(),
        holderDocumentType: z.enum(['CC', 'CE', 'PPT', 'PASAPORTE', 'NIT']).optional(),
        holderDocument: z.string().min(5).max(30).optional(),
      }).refine((x) => x.type !== 'CUENTA_BANCARIA' || x.bankCode, 'bankCode es obligatorio para CUENTA_BANCARIA'),
      body,
    );
    return this.payouts.addMethod(id, b);
  }

  @Get('users/:id/payout-methods')
  async listMethods(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser(id);
    return this.payouts.listMethods(id);
  }

  @Delete('payout-methods/:id')
  async deactivate(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser((await this.payouts.method(id)).user_id);
    return this.payouts.deactivateMethod(id);
  }

  /** Solicita un retiro. Idempotente por idempotencyKey (o el encabezado Idempotency-Key). */
  @Post('users/:id/payouts')
  @Roles('CITIZEN', 'DRIVER')
  async request(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Headers('idempotency-key') idemKey: string | undefined, @Res({ passthrough: true }) res: any) {
    await this.access.assertUser(id);
    const b = parse(z.object({ amountCop: z.number().int().positive(), methodId: uuid, idempotencyKey: z.string().min(1).max(200).optional() }), body);
    const r = await this.payouts.request(id, { ...b, idempotencyKey: b.idempotencyKey ?? idemKey });
    if (r.replay) res.status(200);
    return r;
  }

  @Get('users/:id/payouts')
  async listForUser(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser(id);
    return this.payouts.list({ userId: id });
  }

  @Get('payouts')
  @Roles('PLATFORM_ADMIN')
  list(@Query() q: unknown) {
    return this.payouts.list(parse(z.object({ status: z.enum(PAYOUT_STATUSES).optional(), userId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q));
  }

  @Get('payouts/:id')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    const p = await this.payouts.get(id);
    await this.access.assertUser(p.user_id);
    return p;
  }

  @Post('payouts/:id/cancel')
  async cancel(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser((await this.payouts.get(id)).user_id);
    return this.payouts.cancel(id);
  }

  @Post('payouts/:id/retry')
  @Roles('PLATFORM_ADMIN')
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.payouts.retry(id);
  }

  /** Pruebas del frontend: cierra un retiro SANDBOX como si llegara el webhook. Nunca en producción. */
  @Post('payouts/:id/sandbox/complete')
  @Roles('PLATFORM_ADMIN')
  simulate(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    if (this.config.production && this.config.authEnabled) throw new ForbiddenException('No disponible en producción');
    const b = parse(z.object({ outcome: z.enum(['PAID', 'FAILED']), reason: z.string().max(200).optional() }), body);
    return this.payouts.simulate(id, b.outcome, b.reason);
  }

  /** Webhook de la pasarela: público, autenticado por su firma. Responde 200 aunque sea repetido. */
  @Post('payouts/webhook/:provider')
  @Public()
  @HttpCode(200)
  webhook(@Param('provider') provider: string, @Req() req: any, @Body() body: unknown) {
    return this.payouts.webhook(parse(z.enum(['sandbox', 'wompi', 'SANDBOX', 'WOMPI']), provider), req.headers, req.rawBody, body);
  }
}
