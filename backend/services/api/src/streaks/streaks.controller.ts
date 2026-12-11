import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { StreaksService } from './streaks.service.js';

@Controller()
export class StreaksController {
  constructor(private readonly streaks: StreaksService) {}

  @Get('streaks/milestones')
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
  @Roles('B2B_ADMIN')
  recompute(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.streaks.recomputeNow(userId);
  }

  @Get('users/:id/streak')
  @Roles('CITIZEN')
  summary(@Param('id', ParseUUIDPipe) id: string) {
    return this.streaks.summary(id);
  }

  @Get('users/:id/streak/calendar')
  @Roles('CITIZEN')
  calendar(@Param('id', ParseUUIDPipe) id: string, @Query() q: unknown) {
    return this.streaks.calendar(id, parse(z.object({ days: z.coerce.number().int().min(1).max(366).default(30) }), q).days);
  }
}
