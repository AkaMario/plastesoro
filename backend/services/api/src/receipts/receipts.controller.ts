import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { RECEIPT_CHOICES, RECEIPT_CODE_REGEX, RECEIPT_STATUSES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { AuditService } from '../common/audit.service.js';
import { NodeAccess, Public, Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { ReceiptsService } from './receipts.service.js';

const code = z
  .string()
  .transform((s) => s.trim().toUpperCase())
  .pipe(z.string().regex(RECEIPT_CODE_REGEX, 'Código inválido (formato R-XXXX-XXXX o B-XXXX-XXXX)'));

@Controller()
export class ReceiptsController {
  constructor(
    private readonly receipts: ReceiptsService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  // ───────────── Garita ─────────────

  /** Lo que lleva la persona que está depositando (la pantalla lo muestra en vivo). */
  @Get('nodes/:id/receipt')
  @Roles('SYSTEM_NODE', 'VALIDATOR_P2', 'B2B_ADMIN')
  @NodeAccess()
  async current(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertNode(id);
    return this.receipts.current(id);
  }

  /** La persona elige efectivo o bono: se emite el recibo y vuelve lo que se imprime. */
  @Post('nodes/:id/receipt/close')
  @Roles('SYSTEM_NODE')
  async close(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertNode(id);
    const b = parse(z.object({ choice: z.enum(RECEIPT_CHOICES) }), body);
    return this.receipts.close(id, b.choice);
  }

  // ───────────── Recibos ─────────────

  @Get('receipts')
  @Roles('VALIDATOR_P2')
  list(@Query() q: unknown) {
    const f = parse(
      z.object({ nodeId: uuid.optional(), status: z.enum(RECEIPT_STATUSES).optional(), limit: z.coerce.number().int().min(1).max(500).optional() }),
      q,
    );
    return this.receipts.list(f);
  }

  /** Consulta pública: cualquiera con el recibo en la mano ve si vale y cuánto. */
  @Get('receipts/:code')
  @Public()
  byCode(@Param('code') c: string) {
    return this.receipts.byCode(parse(code, c));
  }

  /** Cobro en el punto de canje: uno o varios recibos en una atención. */
  @Post('receipts/redeem')
  @Roles('REDEMPTION_CASHIER')
  async redeem(@Body() body: unknown) {
    const b = parse(z.object({ codes: z.array(code).min(1).max(50), cashierId: uuid.optional(), pointId: uuid.optional() }), body);
    const actor = this.access.actorUserId();
    const cashierId = actor ?? b.cashierId ?? null;
    const staff = await this.receipts.staffOf(cashierId);
    if (actor && this.access.role() === 'REDEMPTION_CASHIER' && b.pointId && staff.redemptionPointId && b.pointId !== staff.redemptionPointId) {
      throw new ForbiddenException('Solo puedes cobrar en tu punto de canje');
    }
    return this.receipts.redeem({ codes: b.codes, cashierId, pointId: staff.redemptionPointId ?? b.pointId ?? null });
  }

  @Get('redemptions')
  @Roles('REDEMPTION_CASHIER')
  async redemptions(@Query() q: unknown) {
    const f = parse(z.object({ cashierId: uuid.optional(), today: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
    const actor = this.access.role() === 'REDEMPTION_CASHIER' ? this.access.actorUserId() : null;
    return this.receipts.redemptions({ cashierId: actor ?? f.cashierId ?? null, today: f.today !== 'false', limit: f.limit });
  }

  /** Vence recibos y bonos pasados los 20 días (también se vencen solos al consultarlos). */
  @Post('receipts/expire')
  @Roles('PLATFORM_ADMIN')
  async expire() {
    const r = await this.receipts.expireDue();
    await this.audit.record(null, { action: 'RECEIPTS_EXPIRE', table: 'receipts', after: r });
    return r;
  }

  // ───────────── Bonos ─────────────

  @Get('vouchers/:code')
  @Public()
  voucher(@Param('code') c: string) {
    return this.receipts.voucherByCode(parse(code, c));
  }

  /** El comercio aliado recibe el bono. */
  @Post('vouchers/:code/redeem')
  @Roles('MERCHANT')
  async redeemVoucher(@Param('code') c: string, @Body() body: unknown) {
    const b = parse(z.object({ merchantId: uuid.optional() }), body ?? {});
    const actor = this.access.actorUserId();
    const staff = await this.receipts.staffOf(actor);
    if (this.access.role() === 'MERCHANT') {
      if (!staff.merchantId) throw new ForbiddenException('Tu usuario no está asociado a un comercio');
      if (b.merchantId && b.merchantId !== staff.merchantId) throw new ForbiddenException('Solo puedes recibir bonos en tu comercio');
    }
    const merchantId = staff.merchantId ?? b.merchantId;
    if (!merchantId) throw new ForbiddenException('Falta el comercio (merchantId)');
    return this.receipts.redeemVoucher({ code: parse(code, c), merchantId, actorUserId: actor });
  }

  @Get('vouchers')
  @Roles('MERCHANT')
  async vouchers(@Query() q: unknown) {
    const f = parse(z.object({ merchantId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
    const staff = this.access.role() === 'MERCHANT' ? await this.receipts.staffOf(this.access.actorUserId()) : null;
    return this.receipts.vouchers({ merchantId: staff?.merchantId ?? f.merchantId ?? null, limit: f.limit });
  }

  // ───────────── Mapa (público) ─────────────

  @Get('redemption-points')
  @Public()
  points() {
    return this.receipts.points();
  }

  @Get('merchants')
  @Public()
  merchants() {
    return this.receipts.merchants();
  }
}
