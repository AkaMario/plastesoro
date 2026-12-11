import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Public, Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { StreaksService } from './streaks.service.js';

@Controller()
export class StreaksController {
  constructor(
    private readonly streaks: StreaksService,
    private readonly access: AccessService,
  ) {}

  @Get('streaks/milestones')
  @Public()
  milestones() {
    return this.streaks.milestones();
  }

  @Get('streaks/leaderboard')
  leaderboard(@Query() q: unknown) {
    const b = parse(z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), zoneId: uuid.optional() }), q);
    return this.streaks.leaderboard(b.limit, b.zoneId);
  }

  /** Soporte: recalcula la racha desde los depósitos (idempotente). */
  @Post('streaks/recompute/:userId')
  @Roles('PLATFORM_ADMIN')
  recompute(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.streaks.recomputeNow(userId);
  }

  @Get('users/:id/streak')
  @Roles('CITIZEN')
  async summary(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertUser(id);
    return this.streaks.summary(id);
  }

  @Get('users/:id/streak/calendar')
  @Roles('CITIZEN')
  async calendar(@Param('id', ParseUUIDPipe) id: string, @Query() q: unknown) {
    await this.access.assertUser(id);
    return this.streaks.calendar(id, parse(z.object({ days: z.coerce.number().int().min(1).max(366).default(30) }), q).days);
  }
}
