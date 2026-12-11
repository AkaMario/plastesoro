-- Plastesoro · esquema inicial
-- FSM del lote, ledger escrow de doble entrada append-only con hash encadenado,
-- nodos (garitas) y bloques, logística híbrida, facturación B2B y certificados Ley REP.
--
-- Compatible con Supabase: tablas en public con RLS activado y sin políticas (solo el
-- backend, dueño de las tablas, las lee y escribe), sin permisos para anon/authenticated,
-- y PostGIS en el schema extensions si existe.

set local search_path = public, extensions;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'extensions') then
    execute 'create extension if not exists postgis with schema extensions';
  else
    execute 'create extension if not exists postgis';
  end if;
end $$;

-- ───────────────────────── Identidad ─────────────────────────

create table organizations (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  nit              text unique,
  price_per_kg_cop integer not null default 2000 check (price_per_kg_cop >= 0),
  uses_own_fleet   boolean not null default false,
  created_at       timestamptz not null default now()
);

create table users (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id),
  role            text not null check (role in ('CITIZEN','DRIVER','FLEET_OPERATOR','VALIDATOR_P2','B2B_ADMIN','SYSTEM_NODE')),
  full_name       text not null,
  email           text unique,
  phone           text,
  trust_score     integer not null default 50 check (trust_score between 0 and 100),
  verified        boolean not null default false,
  available       boolean not null default false,
  last_location   geography(Point, 4326),
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now()
);
create index users_last_location_gix on users using gist (last_location);
create index users_role_available_idx on users (role, available);

-- ───────────────────────── Geografía y nodos ─────────────────────────

create table zones (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  kind       text not null check (kind in ('ESTABLECIMIENTO','PLAYA','CANO')),
  multiplier numeric(4,2) not null check (multiplier > 0),
  area       geometry(MultiPolygon, 4326) not null,
  created_at timestamptz not null default now()
);
create index zones_area_gix on zones using gist (area);

create table nodes (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  name            text not null,
  organization_id uuid not null references organizations(id),
  location        geography(Point, 4326) not null,
  zone_id         uuid references zones(id),
  status          text not null default 'PENDING_ACTIVATION'
                  check (status in ('PENDING_ACTIVATION','ACTIVE','MAINTENANCE','INACTIVE')),
  firmware        text,
  setup_fee_cop   integer not null default 450000 check (setup_fee_cop >= 0),
  monthly_fee_cop integer not null default 380000 check (monthly_fee_cop >= 0),
  activated_at    timestamptz,
  last_seen_at    timestamptz,
  created_at      timestamptz not null default now()
);
create index nodes_location_gix on nodes using gist (location);
create index nodes_org_idx on nodes (organization_id);

create table node_blocks (
  id             uuid primary key default gen_random_uuid(),
  node_id        uuid not null references nodes(id),
  level          smallint not null check (level between 1 and 4),
  polymer        text check (polymer in ('PET','HDPE','PP','LDPE','OTRO')),
  capacity_g     integer not null default 20000 check (capacity_g > 0),
  fill_ratio     numeric(5,4) not null default 0 check (fill_ratio between 0 and 1),
  locked         boolean not null default false,
  current_lot_id uuid,
  updated_at     timestamptz not null default now(),
  unique (node_id, level)
);

create table node_sessions (
  id         uuid primary key default gen_random_uuid(),
  node_id    uuid not null references nodes(id),
  user_id    uuid not null references users(id),
  token_jti  text not null unique,
  opened_at  timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at  timestamptz
);
create index node_sessions_open_idx on node_sessions (node_id, expires_at desc) where closed_at is null;

create table block_telemetry (
  id          bigint generated always as identity primary key,
  node_id     uuid not null references nodes(id),
  block_id    uuid not null references node_blocks(id),
  fill_ratio  numeric(5,4) not null check (fill_ratio between 0 and 1),
  locked      boolean not null,
  battery_pct numeric(5,2),
  reported_at timestamptz not null,
  received_at timestamptz not null default now()
);
create index block_telemetry_block_idx on block_telemetry (block_id, reported_at desc);

-- ───────────────────────── Logística ─────────────────────────

create table fleet_vehicles (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  plate           text not null unique,
  kind            text not null default 'MOTOCARRO' check (kind in ('MOTOCARRO','FURGON','CAMION','LANCHA','BICICLETA')),
  capacity_kg     integer not null default 300 check (capacity_kg > 0),
  driver_user_id  uuid references users(id),
  active          boolean not null default true,
  created_at      timestamptz not null default now()
);
create index fleet_vehicles_org_idx on fleet_vehicles (organization_id) where active;

create table pickup_orders (
  id              uuid primary key default gen_random_uuid(),
  status          text not null default 'PENDING'
                  check (status in ('PENDING','ASSIGNED','IN_PROGRESS','DELIVERED','CANCELLED')),
  channel         text not null check (channel in ('OWN_FLEET','OPEN_NETWORK')),
  organization_id uuid references organizations(id),
  driver_user_id  uuid references users(id),
  vehicle_id      uuid references fleet_vehicles(id),
  node_ids        uuid[] not null default '{}',
  created_at      timestamptz not null default now(),
  assigned_at     timestamptz,
  accepted_at     timestamptz,
  started_at      timestamptz,
  delivered_at    timestamptz,
  cancelled_at    timestamptz
);
create index pickup_orders_status_idx on pickup_orders (status);
create index pickup_orders_driver_idx on pickup_orders (driver_user_id);

-- ───────────────────────── Lotes (FSM) ─────────────────────────

create table lots (
  id                   uuid primary key default gen_random_uuid(),
  node_id              uuid not null references nodes(id),
  block_id             uuid not null references node_blocks(id),
  polymer              text check (polymer in ('PET','HDPE','PP','LDPE','OTRO')),
  state                text not null default 'CAPTURED_PENDING_AUDIT'
                       check (state in ('CAPTURED_PENDING_AUDIT','BLOCK_LOCKED_AWAITING_PICKUP','IN_TRANSIT',
                                        'AUDITED_APPROVED','SETTLED','REJECTED','DISPUTED')),
  seal_code            text unique,
  estimated_weight_g   integer not null default 0 check (estimated_weight_g >= 0),
  audited_net_weight_g integer check (audited_net_weight_g >= 0),
  purity               numeric(5,4) check (purity between 0 and 1),
  pickup_order_id      uuid references pickup_orders(id),
  collected_by         uuid references users(id),
  audited_by           uuid references users(id),
  rejection_reason     text,
  opened_at            timestamptz not null default now(),
  locked_at            timestamptz,
  collected_at         timestamptz,
  audited_at           timestamptz,
  settled_at           timestamptz,
  created_at           timestamptz not null default now()
);
-- Un solo lote abierto por bloque.
create unique index lots_one_open_per_block on lots (block_id) where state = 'CAPTURED_PENDING_AUDIT';
create index lots_state_idx on lots (state);
create index lots_pickup_order_idx on lots (pickup_order_id);
create index lots_node_idx on lots (node_id);

alter table node_blocks
  add constraint node_blocks_current_lot_fk foreign key (current_lot_id) references lots(id);

create table lot_events (
  id            bigint generated always as identity primary key,
  lot_id        uuid not null references lots(id),
  from_state    text,
  to_state      text not null,
  actor_user_id uuid references users(id),
  payload       jsonb not null default '{}',
  created_at    timestamptz not null default now()
);
create index lot_events_lot_idx on lot_events (lot_id, id);

-- ───────────────────────── Depósitos y tarifas ─────────────────────────

create table tariffs (
  id          uuid primary key default gen_random_uuid(),
  beneficiary text not null check (beneficiary in ('USER','DRIVER')),
  polymer     text check (polymer in ('PET','HDPE','PP','LDPE','OTRO')),
  cop_per_kg  integer not null check (cop_per_kg >= 0),
  updated_at  timestamptz not null default now(),
  unique nulls not distinct (beneficiary, polymer)
);

create table deposits (
  id                uuid primary key default gen_random_uuid(),
  idempotency_key   text not null unique,
  node_id           uuid not null references nodes(id),
  block_id          uuid references node_blocks(id),
  user_id           uuid references users(id),
  lot_id            uuid references lots(id),
  accepted          boolean not null,
  polymer           text check (polymer in ('PET','HDPE','PP','LDPE','OTRO')),
  weight_g          integer check (weight_g >= 0),
  tariff_cop_per_kg integer,
  zone_multiplier   numeric(4,2) not null default 1.00,
  value_cop         bigint not null default 0 check (value_cop >= 0),
  advance_cop       bigint not null default 0 check (advance_cop >= 0),
  photo_url         text,
  rejection_reason  text,
  signed            boolean not null default false,
  captured_at       timestamptz not null,
  created_at        timestamptz not null default now()
);
create index deposits_lot_idx on deposits (lot_id);
create index deposits_user_idx on deposits (user_id);
create index deposits_node_idx on deposits (node_id, captured_at);

-- ───────────────────────── Ledger escrow ─────────────────────────

create table accounts (
  id         uuid primary key default gen_random_uuid(),
  owner_type text not null check (owner_type in ('USER','ORG','PLATFORM')),
  owner_id   uuid,
  kind       text not null check (kind in ('EN_VALIDACION','ADELANTO','DISPONIBLE','POR_COBRAR',
                                           'ESCROW_FONDEO','INGRESOS','PAGOS_SALIENTES')),
  created_at timestamptz not null default now(),
  unique nulls not distinct (owner_type, owner_id, kind),
  check ((owner_type = 'PLATFORM') = (owner_id is null))
);

create table ledger_transactions (
  id              uuid primary key default gen_random_uuid(),
  seq             bigint generated always as identity unique,
  type            text not null check (type in ('HOLD','ADVANCE','RELEASE','REVERSAL','PAYOUT')),
  lot_id          uuid references lots(id),
  deposit_id      uuid references deposits(id),
  idempotency_key text not null unique,
  description     text,
  prev_hash       text,
  hash            text not null unique,
  created_at      timestamptz not null
);
create index ledger_transactions_lot_idx on ledger_transactions (lot_id);

create table ledger_postings (
  id             bigint generated always as identity primary key,
  transaction_id uuid not null references ledger_transactions(id),
  account_id     uuid not null references accounts(id),
  amount_cop     bigint not null check (amount_cop <> 0)
);
create index ledger_postings_tx_idx on ledger_postings (transaction_id);
create index ledger_postings_account_idx on ledger_postings (account_id);

-- Partida doble: al cerrar la transacción SQL, cada asiento contable suma cero y tiene ≥2 líneas.
create function ledger_assert_balanced() returns trigger
language plpgsql set search_path = public as $$
declare
  tx uuid;
  total bigint;
  lines integer;
begin
  if tg_table_name = 'ledger_transactions' then
    tx := new.id;
  else
    tx := new.transaction_id;
  end if;
  select coalesce(sum(amount_cop), 0), count(*) into total, lines
    from ledger_postings where transaction_id = tx;
  if lines < 2 then
    raise exception 'Asiento % con % línea(s): se exigen al menos 2', tx, lines using errcode = '23514';
  end if;
  if total <> 0 then
    raise exception 'Asiento % descuadrado: suma % COP', tx, total using errcode = '23514';
  end if;
  return null;
end $$;

create constraint trigger ledger_transactions_balanced
  after insert on ledger_transactions deferrable initially deferred
  for each row execute function ledger_assert_balanced();
create constraint trigger ledger_postings_balanced
  after insert on ledger_postings deferrable initially deferred
  for each row execute function ledger_assert_balanced();

-- Tablas append-only: se prohíbe UPDATE, DELETE y TRUNCATE.
create function forbid_mutation() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'La tabla % es append-only: % no permitido', tg_table_name, tg_op using errcode = '42501';
end $$;

do $$
declare t text;
begin
  foreach t in array array['ledger_transactions','ledger_postings','lot_events'] loop
    execute format('create trigger %I before update or delete on %I for each row execute function forbid_mutation()', t || '_no_mutation', t);
    execute format('create trigger %I before truncate on %I for each statement execute function forbid_mutation()', t || '_no_truncate', t);
  end loop;
end $$;

create view account_balances with (security_invoker = true) as
  select a.id as account_id, a.owner_type, a.owner_id, a.kind,
         coalesce(sum(p.amount_cop), 0)::bigint as balance_cop
    from accounts a
    left join ledger_postings p on p.account_id = a.id
   group by a.id;

-- ───────────────────────── Facturación B2B ─────────────────────────

create table billing_charges (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  node_id         uuid references nodes(id),
  lot_id          uuid references lots(id),
  kind            text not null check (kind in ('SETUP','MONTHLY','PER_KG')),
  period          text check (period ~ '^\d{4}-\d{2}$'),
  quantity_kg     numeric(12,3),
  amount_cop      bigint not null check (amount_cop >= 0),
  created_at      timestamptz not null default now()
);
create unique index billing_setup_once on billing_charges (node_id) where kind = 'SETUP';
create unique index billing_monthly_once on billing_charges (node_id, period) where kind = 'MONTHLY';
create unique index billing_per_kg_once on billing_charges (lot_id) where kind = 'PER_KG';
create index billing_org_period_idx on billing_charges (organization_id, period);

-- ───────────────────────── Cumplimiento Ley REP ─────────────────────────

create table rep_certificates (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references organizations(id),
  period            text not null check (period ~ '^\d{4}-\d{2}$'),
  verification_code text not null unique,
  total_kg          numeric(14,3) not null,
  content           jsonb not null,
  content_hash      text not null,
  issued_at         timestamptz not null default now(),
  unique (organization_id, period)
);
create trigger rep_certificates_no_mutation before update or delete on rep_certificates
  for each row execute function forbid_mutation();
create trigger rep_certificates_no_truncate before truncate on rep_certificates
  for each statement execute function forbid_mutation();

-- ───────────────────────── Tokens e idempotencia ─────────────────────────

create table used_tokens (
  jti        text primary key,
  kind       text not null,
  used_at    timestamptz not null default now(),
  expires_at timestamptz not null
);

create table idempotency_keys (
  key             text primary key,
  request_hash    text not null,
  status          text not null default 'IN_PROGRESS' check (status in ('IN_PROGRESS','DONE')),
  response_status integer,
  response_body   jsonb,
  created_at      timestamptz not null default now()
);

-- ───────────────────────── Tarifas base ─────────────────────────

insert into tariffs (beneficiary, polymer, cop_per_kg) values
  ('USER', 'PET', 1200),
  ('USER', 'HDPE', 1000),
  ('USER', 'PP', 800),
  ('USER', 'LDPE', 500),
  ('USER', 'OTRO', 300),
  ('DRIVER', null, 300);

-- ───────────────────────── Seguridad (Supabase) ─────────────────────────

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon;
    revoke all on all sequences in schema public from anon;
    revoke execute on function public.ledger_assert_balanced(), public.forbid_mutation() from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all tables in schema public from authenticated;
    revoke all on all sequences in schema public from authenticated;
    revoke execute on function public.ledger_assert_balanced(), public.forbid_mutation() from authenticated;
  end if;
  revoke execute on function public.ledger_assert_balanced(), public.forbid_mutation() from public;
end $$;
