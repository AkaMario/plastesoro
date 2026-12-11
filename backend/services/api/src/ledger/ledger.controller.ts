import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { LedgerService } from './ledger.service.js';

@Controller()
export class LedgerController {
  constructor(
    private readonly ledger: LedgerService,
    private readonly access: AccessService,
  ) {}

  @Get('ledger/verify')
  @Roles('VALIDATOR_P2')
  verify() {
    return this.ledger.verify();
  }

  @Get('users/:id/wallet')
  @Roles('CITIZEN', 'DRIVER')
  async wallet(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser(id);
    return this.ledger.wallet(id);
  }

  @Get('users/:id/ledger')
  @Roles('CITIZEN', 'DRIVER')
  async history(@Param('id', ParseUUIDPipe) id: string, @Query('limit') limit?: string) {
    await this.access.assertUser(id);
    return this.ledger.userLedger(id, Math.min(500, Number(limit) || 100));
  }
}
