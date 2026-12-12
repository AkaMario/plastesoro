var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, NotFoundException } from '@nestjs/common';
import { computeStreak, displayedStreak, nextStreakMilestone, STREAK_TIMEZONE, streakDay, } from '@plastesoro/contracts';
import { DbService } from '../common/db.service.js';
const TODAY = `(now() at time zone '${STREAK_TIMEZONE}')::date`;
/**
 * Rachas: días seguidos con al menos un depósito aceptado (hora de Colombia), con
 * congeladores (1 cada 7 días, máx. 2) que cubren un día perdido. El estado se recalcula
 * siempre desde deposits, así que es idempotente; los logros son append-only.
 */
let StreaksService = class StreaksService {
    constructor(db) {
        this.db = db;
    }
    /** Recalcula y guarda la racha del usuario dentro de la transacción dada. Devuelve logros nuevos. */
    async recompute(c, userId) {
        // Serializa por usuario: dos depósitos simultáneos no se pisan.
        await c.query('select pg_advisory_xact_lock(hashtext($1))', [`streak:${userId}`]);
        const r = await c.query(`select distinct to_char((captured_at at time zone '${STREAK_TIMEZONE}')::date, 'YYYY-MM-DD') as day
         from deposits where user_id = $1 and accepted`, [userId]);
        const state = computeStreak(r.rows.map((x) => x.day));
        await c.query(`insert into user_streaks (user_id, current_days, longest_days, freezes_available, freezes_used, current_start_date, last_activity_date, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7, now())
       on conflict (user_id) do update set current_days = excluded.current_days, longest_days = excluded.longest_days,
         freezes_available = excluded.freezes_available, freezes_used = excluded.freezes_used,
         current_start_date = excluded.current_start_date, last_activity_date = excluded.last_activity_date, updated_at = now()`, [userId, state.currentDays, state.longestDays, state.freezesAvailable, state.freezesUsed, state.currentStartDate, state.lastActivityDate]);
        const a = await c.query(`insert into user_streak_achievements (user_id, milestone_days, streak_start_date)
       select $1, days, $3 from streak_milestones where days <= $2
       on conflict (user_id, milestone_days) do nothing returning milestone_days`, [userId, state.longestDays, state.currentStartDate]);
        return { state, newAchievements: a.rows.map((x) => x.milestone_days).sort((x, y) => x - y) };
    }
    async recomputeNow(userId) {
        await this.ensureUser(userId);
        const r = await this.db.tx((c) => this.recompute(c, userId));
        return { newAchievements: r.newAchievements, streak: await this.summary(userId) };
    }
    async summary(userId) {
        await this.ensureUser(userId);
        const row = await this.db.one(`select current_days, longest_days, freezes_available, freezes_used,
              to_char(current_start_date, 'YYYY-MM-DD') as start, to_char(last_activity_date, 'YYYY-MM-DD') as last,
              to_char(${TODAY}, 'YYYY-MM-DD') as today
         from (select 1) x left join user_streaks s on s.user_id = $1`, [userId]);
        const state = {
            currentDays: row?.current_days ?? 0,
            longestDays: row?.longest_days ?? 0,
            freezesAvailable: row?.freezes_available ?? 0,
            freezesUsed: row?.freezes_used ?? 0,
            currentStartDate: row?.start ?? null,
            lastActivityDate: row?.last ?? null,
        };
        const shown = displayedStreak(state, row?.today ?? streakDay(new Date()));
        const next = nextStreakMilestone(shown.days);
        const achievements = await this.db.query(`select a.milestone_days as days, m.name, m.badge, a.achieved_at as "achievedAt"
         from user_streak_achievements a join streak_milestones m on m.days = a.milestone_days
        where a.user_id = $1 order by a.milestone_days`, [userId]);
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
    leaderboard(limit, zoneId) {
        return this.db.query(`with t as (select ${TODAY} as today)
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
        limit $1`, [limit, zoneId ?? null]);
    }
    /** Calendario de los últimos N días: depósitos aceptados y kg por día. */
    async calendar(userId, days) {
        await this.ensureUser(userId);
        return this.db.query(`select to_char(d::date, 'YYYY-MM-DD') as day, count(x.id)::int as deposits,
              (coalesce(sum(x.weight_g), 0) / 1000.0)::float8 as kg
         from generate_series(${TODAY} - ($2::int - 1), ${TODAY}, interval '1 day') d
         left join deposits x on x.user_id = $1 and x.accepted
              and (x.captured_at at time zone '${STREAK_TIMEZONE}')::date = d::date
        group by d order by d`, [userId, days]);
    }
    async ensureUser(userId) {
        const u = await this.db.one(`select id from users where id = $1`, [userId]);
        if (!u)
            throw new NotFoundException('Usuario no encontrado');
    }
};
StreaksService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService])
], StreaksService);
export { StreaksService };
//# sourceMappingURL=streaks.service.js.map