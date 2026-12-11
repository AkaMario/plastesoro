import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles } from '../common/roles.js';
import { parse, period, uuid, z } from '../common/zod.js';
import { ComplianceService } from './compliance.service.js';

@Controller('compliance/certificates')
export class ComplianceController {
  constructor(private readonly compliance: ComplianceService) {}

  @Post()
  @Roles('B2B_ADMIN')
  issue(@Body() body: unknown) {
    const b = parse(z.object({ organizationId: uuid, period }), body);
    return this.compliance.issue(b.organizationId, b.period);
  }

  @Get()
  @Roles('B2B_ADMIN')
  list(@Query() q: unknown) {
    return this.compliance.list(parse(z.object({ organizationId: uuid.optional() }), q).organizationId);
  }

  /** Público: cualquiera con el código puede verificar el certificado. */
  @Get('verify/:code')
  verify(@Param('code') code: string) {
    return this.compliance.verify(parse(z.string().regex(/^REP-\d{6}-[0-9A-F]{8}$/), code));
  }
}
