-- 0004 · Recibos impresos, puntos de canje y bonos en comercios aliados.
--
-- Modelo: cualquier persona deposita en la garita sin app ni cuenta. Al terminar elige en la
-- pantalla «efectivo» o «bono» y la garita imprime un recibo con un código. En un punto de canje
-- un cajero (REDEMPTION_CASHIER) lo escanea, lo valida y entrega el efectivo o un bono que vale
-- más (lo financia el comercio). El comercio aliado (MERCHANT) valida el bono al usarlo.
-- Los recibos vencen a los 20 días.
--
-- Todo es aditivo: la sesión por QR y la billetera del reciclador siguen en el esquema, pero el
-- frontend ya no las usa.

-- ───────────────────────── Roles ─────────────────────────

alter table users drop constraint users_role_check;
alter table users add constraint users_role_check
  check (role in ('CITIZEN','DRIVER','FLEET_OPERATOR','VALIDATOR_P2','B2B_ADMIN','SYSTEM_NODE','PLATFORM_ADMIN',
                  'REDEMPTION_CASHIER','MERCHANT'));

-- ───────────────────────── Puntos de canje y comercios ─────────────────────────

create table redemption_points (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  address    text not null,
  location   geography(Point, 4326) not null,
  hours      text not null default 'Lunes a sábado, 8:00 a 18:00',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table merchants (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  kind       text not null default 'RESTAURANTE' check (kind in ('RESTAURANTE','CAFE','TIENDA','OTRO')),
  address    text not null,
  location   geography(Point, 4326) not null,
  -- Qué ofrece a quien llega con un bono (texto para el mapa y la pantalla del canje).
  offer      text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

alter table users add column redemption_point_id uuid references redemption_points(id);
alter table users add column merchant_id uuid references merchants(id);

-- ───────────────────────── Recibos ─────────────────────────

create table receipts (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,
  node_id         uuid not null references nodes(id),
  status          text not null default 'OPEN' check (status in ('OPEN','ISSUED','REDEEMED','EXPIRED')),
  choice          text check (choice in ('CASH','VOUCHER')),
  deposits_count  integer not null default 0 check (deposits_count >= 0),
  weight_g        bigint not null default 0 check (weight_g >= 0),
  value_cop       bigint not null default 0 check (value_cop >= 0),
  opened_at       timestamptz not null default now(),
  last_deposit_at timestamptz,
  issued_at       timestamptz,
  expires_at      timestamptz,
  redeemed_at     timestamptz,
  redemption_id   uuid,
  check ((status = 'OPEN') = (issued_at is null)),
  check (status = 'OPEN' or (choice is not null and expires_at is not null)),
  check ((status = 'REDEEMED') = (redeemed_at is not null))
);
-- Una garita tiene a lo sumo un recibo abierto (la persona que está depositando).
create unique index receipts_one_open_per_node on receipts(node_id) where status = 'OPEN';
create index receipts_status_idx on receipts(status, expires_at);

alter table deposits add column receipt_id uuid references receipts(id);
create index deposits_receipt_idx on deposits(receipt_id);

-- Un depósito aceptado tiene bloque, lote, polímero y peso, y es de un usuario o de un recibo.
alter table deposits drop constraint deposits_accepted_complete;
alter table deposits add constraint deposits_accepted_complete check (
  not accepted or ((user_id is not null or receipt_id is not null) and block_id is not null and lot_id is not null
                   and polymer is not null and weight_g > 0)
);

-- Canjes en el punto: uno por atención (puede cobrar varios recibos a la vez). Append-only.
create table redemptions (
  id           uuid primary key default gen_random_uuid(),
  point_id     uuid references redemption_points(id),
  cashier_id   uuid references users(id),
  receipts     integer not null check (receipts > 0),
  cash_cop     bigint not null default 0 check (cash_cop >= 0),
  voucher_cop  bigint not null default 0 check (voucher_cop >= 0),
  created_at   timestamptz not null default now()
);
alter table receipts add constraint receipts_redemption_fk foreign key (redemption_id) references redemptions(id);

-- Bonos: se emiten en el canje y los valida un comercio aliado.
create table vouchers (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  redemption_id  uuid not null references redemptions(id),
  base_cop       bigint not null check (base_cop > 0),
  value_cop      bigint not null check (value_cop >= base_cop),
  status         text not null default 'ISSUED' check (status in ('ISSUED','REDEEMED','EXPIRED')),
  merchant_id    uuid references merchants(id),
  redeemed_by    uuid references users(id),
  issued_at      timestamptz not null default now(),
  expires_at     timestamptz not null,
  redeemed_at    timestamptz,
  check ((status = 'REDEEMED') = (redeemed_at is not null and merchant_id is not null))
);

-- Bitácora de cada recibo y bono (emitido, cobrado, vencido, bono usado). Append-only.
create table receipt_events (
  id            bigint generated always as identity primary key,
  receipt_id    uuid references receipts(id),
  voucher_id    uuid references vouchers(id),
  type          text not null check (type in ('ISSUED','REDEEMED','EXPIRED','VOUCHER_ISSUED','VOUCHER_REDEEMED','VOUCHER_EXPIRED')),
  actor_user_id uuid references users(id),
  payload       jsonb,
  created_at    timestamptz not null default now(),
  check (receipt_id is not null or voucher_id is not null)
);
create index receipt_events_receipt_idx on receipt_events(receipt_id);

-- ───────────────────────── Ledger ─────────────────────────

alter table accounts drop constraint accounts_kind_check;
alter table accounts add constraint accounts_kind_check
  check (kind in ('EN_VALIDACION','ADELANTO','DISPONIBLE','POR_COBRAR',
                  'ESCROW_FONDEO','INGRESOS','PAGOS_SALIENTES','PAGOS_EN_TRANSITO',
                  'RECIBOS_POR_PAGAR','BONOS_POR_REDIMIR'));

alter table ledger_transactions drop constraint ledger_transactions_type_check;
alter table ledger_transactions add constraint ledger_transactions_type_check
  check (type in ('HOLD','ADVANCE','RELEASE','REVERSAL','PAYOUT','PAYOUT_SETTLED','PAYOUT_REVERSAL',
                  'RECEIPT_HOLD','RECEIPT_REDEEMED','VOUCHER_REDEEMED','RECEIPT_EXPIRED','VOUCHER_EXPIRED'));

-- ───────────────────────── Append-only y seguridad (Supabase) ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['redemptions','receipt_events'] loop
    execute format('create trigger %I before update or delete on %I for each row execute function forbid_mutation()', t || '_no_mutation', t);
    execute format('create trigger %I before truncate on %I for each statement execute function forbid_mutation()', t || '_no_truncate', t);
  end loop;
  foreach t in array array['redemption_points','merchants','receipts','redemptions','vouchers','receipt_events'] loop
    execute format('alter table public.%I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on public.%I from authenticated', t);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all sequences in schema public from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on all sequences in schema public from authenticated;
  end if;
end $$;
