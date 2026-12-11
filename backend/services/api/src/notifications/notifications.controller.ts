import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { AuditService } from '../common/audit.service.js';
import { NotificationsService } from '../common/notifications.service.js';
import { Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';

@Controller()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  @Get('users/:id/notifications')
  async list(@Param('id', ParseUUIDPipe) id: string, @Query() q: unknown) {
    await this.access.assertUser(id);
    const f = parse(z.object({ unreadOnly: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(200).optional() }), q);
    return this.notifications.listForUser(id, { unreadOnly: f.unreadOnly === 'true', limit: f.limit });
  }

  @Post('notifications/:id/read')
  async read(@Param('id', ParseUUIDPipe) id: string) {
    const n = await this.notifications.get(id);
    await this.access.assertUser(n.user_id);
    return this.notifications.markRead(id);
  }

  @Get('alerts')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  alerts(@Query() q: unknown) {
    const f = parse(z.object({ open: z.enum(['true', 'false']).optional(), kind: z.string().max(40).optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
    return this.notifications.listAlerts({ open: f.open === undefined ? undefined : f.open === 'true', kind: f.kind, limit: f.limit, organizationId: this.access.orgScope() });
  }

  @Post('alerts/:id/resolve')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR', 'VALIDATOR_P2')
  async resolve(@Param('id', ParseUUIDPipe) id: string) {
    const a = await this.notifications.getAlert(id);
    if (!this.access.isRole('VALIDATOR_P2')) this.access.assertOrg(a.scope_org);
    const r = await this.notifications.resolveAlert(id, this.access.actorUserId());
    await this.audit.record(null, { action: 'alert.resolve', table: 'alerts', id, before: { resolved_at: a.resolved_at }, after: { resolved_at: r?.resolved_at } });
    return r;
  }

  @Get('admin/actions')
  @Roles('PLATFORM_ADMIN')
  actions(@Query() q: unknown) {
    const f = parse(z.object({ table: z.string().max(60).optional(), targetId: z.string().max(80).optional(), actorUserId: uuid.optional(), limit: z.coerce.number().int().min(1).max(500).optional() }), q);
    return this.audit.list(f);
  }
}
