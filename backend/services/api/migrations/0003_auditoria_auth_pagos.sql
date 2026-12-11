-- Plastesoro · 0003: auditoría, autenticación con Supabase, KYC y pagos (payouts)
--
-- Aditiva: no borra columnas ni datos. Amplía CHECKs (rol PLATFORM_ADMIN, cuenta
-- PAGOS_EN_TRANSITO, asientos PAYOUT_SETTLED/PAYOUT_REVERSAL), agrega bitácoras append-only
-- (trust_events, inspections, admin_actions, node_events) y las tablas de KYC y retiros.
-- Igual que 0001: RLS activado sin políticas y sin permisos para anon/authenticated.

set local search_path = public, extensions;

-- ───────────────────────── Identidad y auth ─────────────────────────

-- Vínculo con auth.users de Supabase (claim "sub" del JWT). Sin FK: auth vive en otro schema
-- y en local/CI no existe.
alter table users add column auth_user_id uuid unique;

alter table users drop constraint users_role_check;
alter table users add constraint users_role_check
  check (role in ('CITIZEN','DRIVER','FLEET_OPERATOR','VALIDATOR_P2','B2B_ADMIN','SYSTEM_NODE','PLATFORM_ADMIN'));

-- Organización de la propia plataforma: dueña de los nodos sin cliente B2B (playas, caños).
-- No se le factura ni genera POR_COBRAR.
alter table organizations add column is_platform boolean not null default false;
create unique index organizations_one_platform on organizations (is_platform) where is_platform;
insert into organizations (id, name, price_per_kg_cop, uses_own_fleet, is_platform)
values ('00000000-0000-4000-8000-000000000001', 'Plastesoro', 0, false, true)
on conflict do nothing;

-- ───────────────────────── Ledger ─────────────────────────

alter table accounts drop constraint accounts_kind_check;
alter table accounts add constraint accounts_kind_check
  check (kind in ('EN_VALIDACION','ADELANTO','DISPONIBLE','POR_COBRAR',
                  'ESCROW_FONDEO','INGRESOS','PAGOS_SALIENTES','PAGOS_EN_TRANSITO'));

alter table ledger_transactions drop constraint ledger_transactions_type_check;
alter table ledger_transactions add constraint ledger_transactions_type_check
  check (type in ('HOLD','ADVANCE','RELEASE','REVERSAL','PAYOUT','PAYOUT_SETTLED','PAYOUT_REVERSAL'));

-- Cada tipo de cuenta pertenece a un tipo de titular y el titular debe existir.
create function accounts_validate_owner() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.kind in ('EN_VALIDACION','ADELANTO','DISPONIBLE') then
    if new.owner_type <> 'USER' or not exists (select 1 from users where id = new.owner_id) then
      raise exception 'Cuenta % exige un usuario existente', new.kind using errcode = '23514';
    end if;
  elsif new.kind = 'POR_COBRAR' then
    if new.owner_type <> 'ORG' or not exists (select 1 from organizations where id = new.owner_id) then
      raise exception 'Cuenta POR_COBRAR exige una organización existente' using errcode = '23514';
    end if;
  elsif new.owner_type <> 'PLATFORM' then
    raise exception 'Cuenta % es de la plataforma', new.kind using errcode = '23514';
  end if;
  return new;
end $$;
create trigger accounts_validate_owner before insert or update on accounts
  for each row execute function accounts_validate_owner();

-- Un depósito aceptado siempre tiene usuario, bloque, lote, polímero y peso.
alter table deposits add constraint deposits_accepted_complete check (
  not accepted or (user_id is not null and block_id is not null and lot_id is not null
                   and polymer is not null and weight_g > 0)
);

-- ───────────────────────── Trust score (historial) ─────────────────────────

create table trust_events (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references users(id),
  delta         integer not null,
  score_after   integer not null check (score_after between 0 and 100),
  reason        text not null check (reason in ('INITIAL','LOT_SETTLED','LOT_REJECTED_OFFENDER','LOT_REJECTED_SHARED','MANUAL')),
  lot_id        uuid references lots(id),
  actor_user_id uuid references users(id),
  note          text,
  created_at    timestamptz not null default now()
);
create index trust_events_user_idx on trust_events (user_id, id);

-- Todo usuario nace con un evento INITIAL: el score se puede reconstruir desde el historial.
create function users_initial_trust_event() returns trigger
language plpgsql set search_path = public as $$
begin
  insert into trust_events (user_id, delta, score_after, reason) values (new.id, new.trust_score, new.trust_score, 'INITIAL');
  return null;
end $$;
create trigger users_initial_trust_event after insert on users
  for each row execute function users_initial_trust_event();

insert into trust_events (user_id, delta, score_after, reason, created_at)
select id, trust_score, trust_score, 'INITIAL', created_at from users order by created_at;

-- ───────────────────────── Inspecciones en Punto 2 ─────────────────────────

create table inspections (
  id                   uuid primary key default gen_random_uuid(),
  lot_id               uuid not null references lots(id),
  inspector_id         uuid references users(id),
  kind                 text not null check (kind in ('AUDIT','REINSPECTION')),
  approved             boolean not null,
  net_weight_g         integer check (net_weight_g >= 0),
  purity               numeric(5,4) check (purity between 0 and 1),
  reason               text,
  offending_deposit_ids uuid[] not null default '{}',
  -- Rutas en Storage (bucket privado) o URLs: [{ "path": "...", "sha256": "..." }]
  photos               jsonb not null default '[]' check (jsonb_typeof(photos) = 'array'),
  created_at           timestamptz not null default now()
);
create index inspections_lot_idx on inspections (lot_id, created_at);

-- ───────────────────────── Auditoría de administración ─────────────────────────

create table admin_actions (
  id            bigint generated always as identity primary key,
  actor_user_id uuid references users(id),
  actor_label   text not null,           -- 'user:<id>', 'node:<id>', 'system' o 'auth-disabled'
  action        text not null,           -- p. ej. 'organization.update', 'kyc.review'
  target_table  text not null,
  target_id     text,
  before        jsonb,
  after         jsonb,
  created_at    timestamptz not null default now()
);
create index admin_actions_target_idx on admin_actions (target_table, target_id, id);
create index admin_actions_actor_idx on admin_actions (actor_user_id, id);

-- ───────────────────────── Bitácora de garitas ─────────────────────────

create table node_events (
  id         bigint generated always as identity primary key,
  node_id    uuid not null references nodes(id),
  block_id   uuid references node_blocks(id),
  type       text not null check (type in ('REAR_DOOR_OPENED','REAR_DOOR_DENIED','GATE_REJECTED','BLOCK_SEALED',
                                           'BLOCK_EMPTIED','STATUS_CHANGED','LOW_BATTERY',
                                           'MAINTENANCE_OPENED','MAINTENANCE_CLOSED')),
  payload    jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index node_events_node_idx on node_events (node_id, id desc);

create table node_maintenance (
  id          uuid primary key default gen_random_uuid(),
  node_id     uuid not null references nodes(id),
  kind        text not null check (kind in ('PREVENTIVO','CORRECTIVO','BATERIA','SENSOR','LIMPIEZA','OTRO')),
  status      text not null default 'OPEN' check (status in ('OPEN','DONE')),
  description text not null,
  resolution  text,
  opened_by   uuid references users(id),
  closed_by   uuid references users(id),
  opened_at   timestamptz not null default now(),
  closed_at   timestamptz,
  check ((status = 'DONE') = (closed_at is not null))
);
create index node_maintenance_open_idx on node_maintenance (node_id) where status = 'OPEN';

-- ───────────────────────── Paradas de ruta ─────────────────────────

create table route_stops (
  id              uuid primary key default gen_random_uuid(),
  pickup_order_id uuid not null references pickup_orders(id),
  node_id         uuid not null references nodes(id),
  seq             smallint not null check (seq >= 1),
  status          text not null default 'PENDING' check (status in ('PENDING','COLLECTED','CANCELLED')),
  collected_at    timestamptz,
  unique (pickup_order_id, node_id),
  unique (pickup_order_id, seq)
);

-- Paradas de las órdenes existentes, en el orden de node_ids.
insert into route_stops (pickup_order_id, node_id, seq, status)
select po.id, x.node_id, x.ord::smallint,
       case po.status when 'CANCELLED' then 'CANCELLED' when 'DELIVERED' then 'COLLECTED' else 'PENDING' end
  from pickup_orders po, unnest(po.node_ids) with ordinality as x(node_id, ord);

-- ───────────────────────── Alertas y notificaciones ─────────────────────────

create table alerts (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('LOW_BATTERY','LOT_DISPUTED','LOT_REJECTED','PAYOUT_FAILED','KYC_PENDING','NODE_MAINTENANCE')),
  severity    text not null default 'WARN' check (severity in ('INFO','WARN','CRITICAL')),
  node_id     uuid references nodes(id),
  lot_id      uuid references lots(id),
  user_id     uuid references users(id),
  organization_id uuid references organizations(id),
  message     text not null,
  payload     jsonb not null default '{}',
  dedupe_key  text,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references users(id)
);
-- Una sola alerta abierta por llave (p. ej. batería baja del mismo nodo).
create unique index alerts_open_dedupe on alerts (dedupe_key) where resolved_at is null and dedupe_key is not null;
create index alerts_open_idx on alerts (created_at desc) where resolved_at is null;

create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users(id),
  kind       text not null,
  title      text not null,
  body       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index notifications_user_idx on notifications (user_id, created_at desc);

-- ───────────────────────── Verificación de identidad (KYC) ─────────────────────────
-- Ley 1581 de 2012: nunca se guarda el número de documento completo. Solo:
--   document_hash  = HMAC-SHA256(KYC_HASH_SALT del servidor, número normalizado) en hex,
--   document_last4 = últimos 4 dígitos para mostrar.
-- La foto del documento vive en un bucket PRIVADO de Supabase Storage (storage_path).

create table verifications (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references users(id),
  document_type    text not null check (document_type in ('CC','CE','PPT','PASAPORTE','NIT')),
  document_hash    text not null check (document_hash ~ '^[0-9a-f]{64}$'),
  document_last4   text not null check (document_last4 ~ '^[0-9A-Z]{1,4}$'),
  full_name        text not null,
  storage_path     text,
  status           text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  rejection_reason text,
  reviewed_by      uuid references users(id),
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now(),
  check ((status = 'PENDING') = (reviewed_at is null))
);
create unique index verifications_one_pending on verifications (user_id) where status = 'PENDING';
-- Un mismo documento no puede verificar dos cuentas.
create unique index verifications_document_once on verifications (document_type, document_hash) where status = 'APPROVED';
create index verifications_status_idx on verifications (status, created_at);

-- Solo se permite revisar una vez (PENDING → APPROVED/REJECTED); el resto es inmutable.
create function verifications_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'verifications no admite DELETE' using errcode = '42501';
  end if;
  if old.status <> 'PENDING' or new.status = 'PENDING'
     or (new.user_id, new.document_type, new.document_hash, new.document_last4, new.full_name, new.created_at)
        is distinct from (old.user_id, old.document_type, old.document_hash, old.document_last4, old.full_name, old.created_at) then
    raise exception 'Verificación % ya revisada o campos inmutables', old.id using errcode = '42501';
  end if;
  return new;
end $$;
create trigger verifications_guard before update or delete on verifications
  for each row execute function verifications_guard();

-- ───────────────────────── Retiros (payouts) ─────────────────────────

create table payout_methods (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references users(id),
  type                  text not null check (type in ('NEQUI','DAVIPLATA','CUENTA_BANCARIA','BRE_B')),
  holder_name           text not null,
  bank_code             text,
  account_type          text check (account_type in ('AHORROS','CORRIENTE')),
  -- Destino (celular, cuenta o llave) y documento del titular, cifrados con AES-256-GCM
  -- (PAYOUT_DATA_KEY). El proveedor los exige para dispersar; nunca se devuelven por la API.
  destination_encrypted text not null,
  destination_last4     text not null,
  holder_document_encrypted text,
  active                boolean not null default true,
  created_at            timestamptz not null default now(),
  check (type <> 'CUENTA_BANCARIA' or (bank_code is not null and account_type is not null))
);
create index payout_methods_user_idx on payout_methods (user_id) where active;

create table payout_requests (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null references users(id),
  method_id             uuid not null references payout_methods(id),
  amount_cop            bigint not null check (amount_cop > 0),
  from_advance_cop      bigint not null default 0 check (from_advance_cop >= 0),
  from_available_cop    bigint not null default 0 check (from_available_cop >= 0),
  status                text not null default 'REQUESTED'
                        check (status in ('REQUESTED','PROCESSING','PAID','FAILED','CANCELLED')),
  provider              text not null check (provider in ('SANDBOX','WOMPI')),
  provider_reference    text unique,
  idempotency_key       text not null unique,
  attempts              integer not null default 0,
  failure_reason        text,
  request_tx_id         uuid not null references ledger_transactions(id),
  settle_tx_id          uuid references ledger_transactions(id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  submitted_at          timestamptz,
  finished_at           timestamptz,
  check (from_advance_cop + from_available_cop = amount_cop)
);
create index payout_requests_user_idx on payout_requests (user_id, created_at desc);
create index payout_requests_status_idx on payout_requests (status, created_at);

-- La máquina de estados del retiro también se exige en la base de datos.
create function payout_requests_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'payout_requests no admite DELETE' using errcode = '42501';
  end if;
  if (new.user_id, new.method_id, new.amount_cop, new.from_advance_cop, new.from_available_cop, new.idempotency_key, new.request_tx_id, new.created_at)
     is distinct from (old.user_id, old.method_id, old.amount_cop, old.from_advance_cop, old.from_available_cop, old.idempotency_key, old.request_tx_id, old.created_at) then
    raise exception 'Campos inmutables del retiro %', old.id using errcode = '42501';
  end if;
  if new.status <> old.status and not (
       (old.status = 'REQUESTED' and new.status in ('PROCESSING','PAID','FAILED','CANCELLED'))
    or (old.status = 'PROCESSING' and new.status in ('PAID','FAILED'))) then
    raise exception 'Transición de retiro no permitida: % -> %', old.status, new.status using errcode = '23514';
  end if;
  if old.status in ('PAID','FAILED','CANCELLED') and new is distinct from old then
    raise exception 'El retiro % está cerrado (%)', old.id, old.status using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger payout_requests_guard before update or delete on payout_requests
  for each row execute function payout_requests_guard();

-- Webhooks recibidos: la llave única evita procesar dos veces el mismo evento.
create table payout_webhook_events (
  id          bigint generated always as identity primary key,
  provider    text not null,
  dedupe_key  text not null,
  payload     jsonb not null,
  received_at timestamptz not null default now(),
  unique (provider, dedupe_key)
);

-- ───────────────────────── Append-only ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['trust_events','inspections','admin_actions','node_events','payout_webhook_events'] loop
    execute format('create trigger %I before update or delete on %I for each row execute function forbid_mutation()', t || '_no_mutation', t);
    execute format('create trigger %I before truncate on %I for each statement execute function forbid_mutation()', t || '_no_truncate', t);
  end loop;
end $$;

-- ───────────────────────── Seguridad (Supabase) ─────────────────────────

do $$
declare
  t text;
  fns text := 'public.accounts_validate_owner(), public.users_initial_trust_event(), public.verifications_guard(), public.payout_requests_guard()';
begin
  foreach t in array array['trust_events','inspections','admin_actions','node_events','node_maintenance','route_stops',
                           'alerts','notifications','verifications','payout_methods','payout_requests','payout_webhook_events'] loop
    execute format('alter table public.%I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on public.%I from authenticated', t);
    end if;
  end loop;
  execute 'revoke execute on function ' || fns || ' from public';
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all sequences in schema public from anon;
    execute 'revoke execute on function ' || fns || ' from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all sequences in schema public from authenticated;
    execute 'revoke execute on function ' || fns || ' from authenticated';
  end if;
end $$;
