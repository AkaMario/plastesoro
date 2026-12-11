-- Plastesoro · rachas de reciclaje
-- Un día cuenta si el usuario tuvo ≥1 depósito ACEPTADO ese día (hora America/Bogota).
-- user_streaks guarda el estado calculado (se recalcula desde deposits en la misma
-- transacción del depósito); los logros son append-only. Las rachas no mueven dinero.

set local search_path = public, extensions;

create table streak_milestones (
  days        integer primary key check (days > 0),
  name        text not null,
  badge       text not null,
  description text not null,
  bonus_cop   integer not null default 0 check (bonus_cop >= 0) -- reservado para un bono futuro
);

insert into streak_milestones (days, name, badge, description) values
  (3, 'Arranque', 'semilla', '3 días seguidos reciclando'),
  (7, 'Semana limpia', 'ola', '7 días seguidos reciclando'),
  (14, 'Guardián de la playa', 'caracol', '14 días seguidos reciclando'),
  (30, 'Mes del mar', 'tortuga', '30 días seguidos reciclando'),
  (60, 'Héroe costero', 'manglar', '60 días seguidos reciclando'),
  (100, 'Leyenda de Cartagena', 'tesoro', '100 días seguidos reciclando');

create table user_streaks (
  user_id            uuid primary key references users(id),
  current_days       integer not null default 0 check (current_days >= 0),
  longest_days       integer not null default 0 check (longest_days >= 0),
  freezes_available  integer not null default 0 check (freezes_available between 0 and 2),
  freezes_used       integer not null default 0 check (freezes_used >= 0),
  current_start_date date,
  last_activity_date date,
  updated_at         timestamptz not null default now()
);
create index user_streaks_leaderboard_idx on user_streaks (current_days desc, last_activity_date desc);

create table user_streak_achievements (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references users(id),
  milestone_days     integer not null references streak_milestones(days),
  streak_start_date  date,
  achieved_at        timestamptz not null default now(),
  unique (user_id, milestone_days)
);
create index user_streak_achievements_user_idx on user_streak_achievements (user_id, achieved_at desc);

create trigger user_streak_achievements_no_mutation before update or delete on user_streak_achievements
  for each row execute function forbid_mutation();
create trigger user_streak_achievements_no_truncate before truncate on user_streak_achievements
  for each statement execute function forbid_mutation();

-- Acelera el cálculo de días con depósito por usuario.
create index deposits_user_accepted_idx on deposits (user_id, captured_at) where accepted;

alter table streak_milestones enable row level security;
alter table user_streaks enable row level security;
alter table user_streak_achievements enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on streak_milestones, user_streaks, user_streak_achievements from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on streak_milestones, user_streaks, user_streak_achievements from authenticated;
  end if;
end $$;
