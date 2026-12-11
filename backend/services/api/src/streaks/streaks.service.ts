import { Injectable, NotFoundException } from '@nestjs/common';
import {
  computeStreak,
  displayedStreak,
  nextStreakMilestone,
  STREAK_TIMEZONE,
  streakDay,
  type StreakState,
  type StreakSummary,
} from '@plastesoro/contracts';
import { DbService, type Queryable } from '../common/db.service.js';

const TODAY = `(now() at time zone '${STREAK_TIMEZONE}')::date`;

/**
 * Rachas: días seguidos con al menos un depósito aceptado (hora de Colombia), con
 * congeladores (1 cada 7 días, máx. 2) que cubren un día perdido. El estado se recalcula
 * siempre desde deposits, así que es idempotente; los logros son append-only.
 */
@Injectable()
export class StreaksService {
  constructor(private readonly db: DbService) {}

  /** Recalcula y guarda la racha del usuario dentro de la transacción dada. Devuelve logros nuevos. */
  async recompute(c: Queryable, userId: string): Promise<{ state: StreakState; newAchievements: number[] }> {
    // Serializa por usuario: dos depósitos simultáneos no se pisan.
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [`streak:${userId}`]);
    const r = await c.query(
      `select distinct to_char((captured_at at time zone '${STREAK_TIMEZONE}')::date, 'YYYY-MM-DD') as day
         from deposits where user_id = $1 and accepted`,
      [userId],
    );
    const state = computeStreak(r.rows.map((x: any) => x.day));
    await c.query(
      `insert into user_streaks (user_id, current_days, longest_days, freezes_available, freezes_used, current_start_date, last_activity_date, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, now())
       on conflict (user_id) do update set current_days = excluded.current_days, longest_days = excluded.longest_days,
         freezes_available = excluded.freezes_available, freezes_used = excluded.freezes_used,
         current_start_date = excluded.current_start_date, last_activity_date = excluded.last_activity_date, updated_at = now()`,
      [userId, state.currentDays, state.longestDays, state.freezesAvailable, state.freezesUsed, state.currentStartDate, state.lastActivityDate],
    );
    const a = await c.query(
      `insert into user_streak_achievements (user_id, milestone_days, streak_start_date)
       select $1, days, $3 from streak_milestones where days <= $2
       on conflict (user_id, milestone_days) do nothing returning milestone_days`,
      [userId, state.longestDays, state.currentStartDate],
    );
    return { state, newAchievements: a.rows.map((x: any) => x.milestone_days).sort((x: number, y: number) => x - y) };
  }

  async recomputeNow(userId: string) {
    await this.ensureUser(userId);
    const r = await this.db.tx((c) => this.recompute(c, userId));
    return { newAchievements: r.newAchievements, streak: await this.summary(userId) };
  }

  async summary(userId: string): Promise<StreakSummary> {
    await this.ensureUser(userId);
    const row = await this.db.one(
      `select current_days, longest_days, freezes_available, freezes_used,
              to_char(current_start_date, 'YYYY-MM-DD') as start, to_char(last_activity_date, 'YYYY-MM-DD') as last,
              to_char(${TODAY}, 'YYYY-MM-DD') as today
         from (select 1) x left join user_streaks s on s.user_id = $1`,
      [userId],
    );
    const state: StreakState = {
      currentDays: row?.current_days ?? 0,
      longestDays: row?.longest_days ?? 0,
      freezesAvailable: row?.freezes_available ?? 0,
      freezesUsed: row?.freezes_used ?? 0,
      currentStartDate: row?.start ?? null,
      lastActivityDate: row?.last ?? null,
    };
    const shown = displayedStreak(state, row?.today ?? streakDay(new Date()));
    const next = nextStreakMilestone(shown.days);
    const achievements = await this.db.query(
      `select a.milestone_days as days, m.name, m.badge, a.achieved_at as "achievedAt"
         from user_streak_achievements a join streak_milestones m on m.days = a.milestone_days
        where a.user_id = $1 order by a.milestone_days`,
      [userId],
    );
    return {
      userId,
      ...state,
      displayedDays: shown.days,
      activeToday: shown.activeToday,
      atRisk: shown.atRisk,
      nextMilestone: next,
      daysToNextMilestone: next ? next.days - shown.days : null,
      achievements,
      bonusCop: 0,
    };
  }

  milestones() {
    return this.db.query(`select days, name, badge, description, bonus_cop from streak_milestones order by days`);
  }

  /** Ranking por racha vigente; opcionalmente solo usuarios que reciclan en nodos de una zona. */
  leaderboard(limit: number, zoneId?: string) {
    return this.db.query(
      `with t as (select ${TODAY} as today)
       select s.user_id, u.full_name, s.current_days, s.longest_days, s.freezes_available,
              to_char(s.last_activity_date, 'YYYY-MM-DD') as last_activity_date,
              s.last_activity_date = t.today as active_today
         from user_streaks s cross join t join users u on u.id = s.user_id
        where s.current_days > 0
          and (s.last_activity_date >= t.today - 1 or (s.last_activity_date = t.today - 2 and s.freezes_available > 0))
          and ($2::uuid is null or exists (
                select 1 from deposits d join nodes n on n.id = d.node_id
                 where d.user_id = s.user_id and d.accepted and n.zone_id = $2))
        order by s.current_days desc, s.longest_days desc, s.last_activity_date desc, u.full_name
        limit $1`,
      [limit, zoneId ?? null],
    );
  }

  /** Calendario de los últimos N días: depósitos aceptados y kg por día. */
  async calendar(userId: string, days: number) {
    await this.ensureUser(userId);
    return this.db.query(
      `select to_char(d::date, 'YYYY-MM-DD') as day, count(x.id)::int as deposits,
              (coalesce(sum(x.weight_g), 0) / 1000.0)::float8 as kg
         from generate_series(${TODAY} - ($2::int - 1), ${TODAY}, interval '1 day') d
         left join deposits x on x.user_id = $1 and x.accepted
              and (x.captured_at at time zone '${STREAK_TIMEZONE}')::date = d::date
        group by d order by d`,
      [userId, days],
    );
  }

  private async ensureUser(userId: string) {
    const u = await this.db.one(`select id from users where id = $1`, [userId]);
    if (!u) throw new NotFoundException('Usuario no encontrado');
  }
}
