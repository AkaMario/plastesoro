import { Body, Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { KYC_DOCUMENT_TYPES, KYC_STATUSES } from '@plastesoro/contracts';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { parse, z } from '../common/zod.js';
import { KycService, normalizeDocument } from './kyc.service.js';

const submitSchema = z.object({
  documentType: z.enum(KYC_DOCUMENT_TYPES),
  documentNumber: z.string().min(5).max(30).refine((s) => /^[0-9A-Z]{5,20}$/.test(normalizeDocument(s)), 'número de documento inválido'),
  fullName: z.string().min(3).max(200),
  /** Ruta en el bucket privado (p. ej. "<auth uid>/cedula-frente.jpg"), subida con supabase-js. */
  storagePath: z.string().min(3).max(300).regex(/^[\w-]+\/[\w\-./]+$/).refine((s) => !s.includes('..'), 'ruta inválida').optional(),
});

@Controller()
export class KycController {
  constructor(
    private readonly kyc: KycService,
    private readonly access: AccessService,
  ) {}

  @Post('users/:id/verifications')
  @Roles('CITIZEN', 'DRIVER')
  async submit(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    await this.access.assertUser(id);
    const b = parse(submitSchema, body);
    const u = this.access.user();
    // La foto debe estar en la carpeta del propio usuario de Supabase.
    if (u && b.storagePath && !this.access.unrestricted() && !b.storagePath.startsWith(`${u.authUserId}/`)) {
      throw new ForbiddenException('storagePath debe empezar por tu id de Supabase Auth');
    }
    return this.kyc.submit(id, b);
  }

  @Get('users/:id/verifications')
  async forUser(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser(id);
    return this.kyc.forUser(id);
  }

  @Get('verifications')
  @Roles('PLATFORM_ADMIN')
  list(@Query() q: unknown) {
    return this.kyc.list(parse(z.object({ status: z.enum(KYC_STATUSES).optional() }), q).status);
  }

  @Post('verifications/:id/review')
  @Roles('PLATFORM_ADMIN')
  review(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ approved: z.boolean(), reason: z.string().min(3).max(500).optional() }), body);
    return this.kyc.review(id, { ...b, reviewerId: this.access.actorUserId() });
  }

  @Get('verifications/:id/document-url')
  @Roles('PLATFORM_ADMIN')
  documentUrl(@Param('id', ParseUUIDPipe) id: string) {
    return this.kyc.documentUrl(id);
  }
}
