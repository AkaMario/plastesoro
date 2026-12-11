import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { currentPeriod, parse, period, previousPeriod, z } from '../common/zod.js';
import { BillingService } from './billing.service.js';

@Controller('billing')
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly access: AccessService,
  ) {}

  @Post('run-monthly')
  @Roles('PLATFORM_ADMIN')
  run(@Body() body: unknown) {
    const b = parse(z.object({ period: period.optional() }), body);
    return this.billing.runMonthly(b.period ?? previousPeriod());
  }

  @Get('organizations/:id/summary')
  @Roles('B2B_ADMIN')
  summary(@Param('id', ParseUUIDPipe) id: string, @Query() q: unknown) {
    this.access.assertOrg(id);
    const b = parse(z.object({ period: period.optional() }), q);
    return this.billing.summary(id, b.period ?? currentPeriod());
  }
}
