import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Roles } from '../common/roles.js';
import { parse, z } from '../common/zod.js';
import { LedgerService } from './ledger.service.js';

@Controller()
export class LedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get('ledger/verify')
  @Roles('B2B_ADMIN', 'VALIDATOR_P2')
  verify() {
    return this.ledger.verify();
  }

  @Get('users/:id/wallet')
  @Roles('CITIZEN', 'DRIVER')
  wallet(@Param('id', ParseUUIDPipe) id: string) {
    return this.ledger.wallet(id);
  }

  @Get('users/:id/ledger')
  @Roles('CITIZEN', 'DRIVER')
  history(@Param('id', ParseUUIDPipe) id: string, @Query('limit') limit?: string) {
    return this.ledger.userLedger(id, Math.min(500, Number(limit) || 100));
  }

  @Post('users/:id/payouts')
  @Roles('CITIZEN', 'DRIVER')
  payout(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown, @Headers('idempotency-key') idemKey?: string) {
    const b = parse(z.object({ amountCop: z.number().int().positive(), idempotencyKey: z.string().min(1).max(200).optional() }), body);
    return this.ledger.payout(id, b.amountCop, b.idempotencyKey ?? idemKey ?? randomUUID());
  }
}
