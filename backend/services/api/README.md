# backend/services/api — Backend de Plastesoro

NestJS 12 (ESM) + PostgreSQL/PostGIS con SQL directo (`pg`), validación con `zod`, cola con BullMQ (Redis) e ingesta MQTT. Una sola build y dos procesos:

| Proceso | Comando | En Render |
| :--- | :--- | :--- |
| API HTTP | `npm start` (`dist/main.js`) | Web Service `plastesoro-api` |
| Worker (cola + MQTT) | `npm run start:worker` (`dist/worker.js`) | Background Worker `plastesoro-worker` |

Los endpoints están **abiertos** por ahora (`AUTH_ENABLED=false`): `@Roles()` documenta quién debe usar cada uno y `RolesGuard` no bloquea nada. Con `AUTH_ENABLED=true` exige JWT de Supabase o firma HMAC de caneca (ver [Autenticación y RBAC](#autenticación-y-rbac)). Contexto general del proyecto: [docs/CONTEXTO.md](../../docs/CONTEXTO.md).

## Correr en local

```bash
# 1) PostGIS 16+ local (Supabase usa Postgres 17; el CI usa uno temporal)
podman run -d --name plastesoro-pg -e POSTGRES_USER=plastesoro -e POSTGRES_PASSWORD=plastesoro \
  -e POSTGRES_DB=plastesoro_test -p 5432:5432 docker.io/postgis/postgis:16-3.4

# 2) Contratos compartidos
npm --prefix backend/packages/contracts ci && npm --prefix backend/packages/contracts run build

# 3) API
cd backend/services/api
cp .env.example .env
npm ci
# ¡Ojo! migrate y seed leen .env: si DATABASE_URL apunta a Supabase, exporta antes una base local
npm run db:check     # valida la conexión (solo lectura)
npm run migrate      # aplica migrations/*.sql (tabla schema_migrations)
npm run seed         # zonas, nodos y usuarios demo de Cartagena (idempotente)
npm run dev          # build + API en :3000 · Swagger en http://localhost:3000/docs
npm test             # pruebas: NO leen .env; usan DATABASE_URL del entorno o la base local de CI
```

Sin `REDIS_URL` la cola corre en línea dentro de la API (despacho y liquidación inmediatos), así las pruebas no necesitan Redis. Con `REDIS_URL` la API solo encola y el Worker procesa.

Simulador de caneca: `backend/simulator/edge-bin-sim` (`node src/cli.mjs --node <id> --user <id> [--mode mqtt]`).

## Reglas de dinero (ledger escrow)

Partida doble en `ledger_transactions` + `ledger_postings` (montos firmados en COP). Un trigger diferido exige que cada asiento sume cero y tenga ≥2 líneas; otros triggers prohíben `UPDATE`, `DELETE` y `TRUNCATE`. Cada asiento lleva `prev_hash` y `hash` (sha256) encadenados, serializados con `pg_advisory_xact_lock`. `GET /ledger/verify` recalcula toda la cadena.

| Movimiento | Cuándo | Asientos |
| :--- | :--- | :--- |
| `HOLD` | depósito aceptado | ESCROW_FONDEO −v · usuario EN_VALIDACION +v, con v = kg × tarifa del polímero × multiplicador de zona |
| `ADVANCE` | usuario verificado con trust ≥ 70 | EN_VALIDACION −0.6v · ADELANTO +0.6v |
| `RELEASE` | auditoría aprobada en Punto 2 (split payment) | por usuario EN_VALIDACION −(h−a), ADELANTO −a, DISPONIBLE +h·min(1, auditado/estimado); ESCROW_FONDEO +Σh; driver DISPONIBLE +kg×300 (solo red abierta); org POR_COBRAR −kg×precio; INGRESOS = resto |
| `REVERSAL` | auditoría rechazada | EN_VALIDACION −(h−a), ADELANTO −a, ESCROW_FONDEO +h (el adelanto ya retirado queda como deuda) |
| `PAYOUT` | solicitud de retiro (KYC aprobado) | ADELANTO positivo primero, luego DISPONIBLE · PAGOS_EN_TRANSITO +monto |
| `PAYOUT_SETTLED` | la pasarela confirma el pago | PAGOS_EN_TRANSITO −monto · PAGOS_SALIENTES +monto |
| `PAYOUT_REVERSAL` | el pago falla o se cancela | PAGOS_EN_TRANSITO −monto · las mismas cuentas del usuario |

Saldo retirable = DISPONIBLE + ADELANTO. Trust score: +1 por lote aprobado; −10 a los infractores señalados o −5 a todos si no se señalan. Cada cambio queda en `trust_events` (append-only), con motivo, lote y actor; `POST /users/:id/trust/recompute` reconstruye el score desde ese historial. Retiros y pasarelas: `docs/PAGOS.md`.

## Autenticación y RBAC

`AUTH_ENABLED=false` (hoy): todo abierto. Con `true`:

- **Personas:** `Authorization: Bearer <access_token de Supabase Auth>`, verificado con `jose`
  contra el JWKS público (`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, en caché) con issuer
  `${SUPABASE_URL}/auth/v1` y audiencia `authenticated`. Opcionalmente acepta el secreto HS256
  heredado (`SUPABASE_JWT_SECRET`).
- El perfil se busca por `users.auth_user_id = sub`, y **el rol sale de la base**.
  `POST /auth/link` crea el perfil `CITIZEN`.
- **Canecas:** sin JWT. Firman cada petición con `x-node-id`, `x-node-timestamp` (ms) y
  `x-node-signature = hex(HMAC(llaveCaneca, nodeRequestSigningPayload(...)))`. Cada firma sirve
  una sola vez y el reloj se acepta con ±5 min. Solo valen en rutas con `@Roles('SYSTEM_NODE')`
  o `@NodeAccess()`.
- `@Roles(...)` limita por rol; `PLATFORM_ADMIN` pasa siempre. El dueño del recurso (propio
  usuario, organización, orden del driver) lo valida `AccessService`.
- El actor queda en `admin_actions`, `trust_events` y `lot_events`.
- En producción con auth activa, la API no arranca si `TOKEN_SECRET`, `NODE_HMAC_MASTER_KEY`,
  `KYC_HASH_SALT` o `PAYOUT_DATA_KEY` tienen el valor de desarrollo.

## Rachas

Un día cuenta si el usuario tuvo al menos un depósito **aceptado** ese día en hora de Colombia. Día siguiente suma 1; mismo día no suma; si salta un solo día y tiene congelador (gana 1 cada 7 días de racha, máx. 2) la racha sigue; si no, vuelve a 1. Se recalcula desde `deposits` en la misma transacción del depósito (idempotente) y se guarda en `user_streaks`; los hitos (3, 7, 14, 30, 60, 100 días) quedan en `user_streak_achievements` (append-only). La racha mostrada (`displayedDays`) es 0 si ya pasó el plazo aunque no haya llegado otro depósito. Hoy las rachas no mueven dinero (`bonus_cop` reservado). Guía del frontend: `docs/FRONTEND.md`.

## FSM del lote

`CAPTURED_PENDING_AUDIT → BLOCK_LOCKED_AWAITING_PICKUP → IN_TRANSIT → AUDITED_APPROVED → SETTLED`, con salida a `REJECTED` o `DISPUTED`. Una disputa se resuelve con una reinspección (`DISPUTED → AUDITED_APPROVED | REJECTED`). Cada auditoría queda en `inspections` con sus fotos. Toda transición pasa por `transitionLot()` de `@plastesoro/contracts` y queda en `lot_events` (append-only).

## Endpoints

Los `POST` aceptan el encabezado `Idempotency-Key`: los reintentos con la misma llave reciben la misma respuesta (`Idempotent-Replay: true`).

| Módulo | Endpoints |
| :--- | :--- |
| Auth | `GET /auth/me`, `POST /auth/link` |
| Identity | `GET /users/:id/trust-events`, `POST /users/:id/trust/recompute`, `POST/GET /organizations`, `GET/PATCH /organizations/:id`, `POST/GET /users`, `GET/PATCH /users/:id`, `PATCH /users/:id/location`, `PATCH /users/:id/availability` |
| Nodes | `POST/GET /nodes`, `GET /nodes/:id`, `PATCH /nodes/:id` (renombrar o mover; recalcula la zona, 409 con recolección pendiente, queda en `admin_actions`), `POST /nodes/:id/activate` (cargo SETUP), `POST /nodes/:id/status`, `GET /nodes/:id/qr` (token 30 s), `POST /nodes/qr/claim` (sesión 120 s), `POST /nodes/:id/telemetry`, `POST /nodes/:id/rear-door/verify` (un solo uso), `GET /nodes/:id/events`, `GET/POST /nodes/:id/maintenance`, `POST /nodes/maintenance/:id/close` |
| Deposits | `POST /deposits` (idempotente por `idempotencyKey`, HMAC opcional u obligatorio con `REQUIRE_SIGNED_DEPOSITS`), `GET /deposits`, `GET /deposits/:id` |
| Lotes | `GET /lots`, `GET /lots/:id`, `GET /lots/:id/history`, `GET /lots/:id/inspections`, `POST /lots/:id/lock`, `/collect` (precinto + geocerca 100 m), `/audit`, `/settle`, `/dispute` |
| Logística | `POST /logistics/dispatch`, `GET /pickup-orders`, `GET /pickup-orders/:id`, `POST /pickup-orders/:id/accept`, `/rear-door-token` (120 s, orden + geocerca), `/deliver`, `/cancel`, `POST/GET /fleet-vehicles`, `PATCH /fleet-vehicles/:id` |
| Wallet | `GET /users/:id/wallet`, `GET /users/:id/ledger`, `GET /ledger/verify` |
| KYC | `POST/GET /users/:id/verifications`, `GET /verifications`, `POST /verifications/:id/review`, `GET /verifications/:id/document-url` |
| Retiros | `POST/GET /users/:id/payout-methods`, `DELETE /payout-methods/:id`, `POST/GET /users/:id/payouts`, `GET /payouts`, `GET /payouts/:id`, `POST /payouts/:id/cancel`, `/retry`, `/sandbox/complete`, `POST /payouts/webhook/:provider` |
| Avisos | `GET /users/:id/notifications`, `POST /notifications/:id/read`, `GET /alerts`, `POST /alerts/:id/resolve`, `GET /admin/actions` |
| Billing | `POST /billing/run-monthly` (idempotente), `GET /billing/organizations/:id/summary?period=YYYY-MM` |
| Compliance | `POST /compliance/certificates`, `GET /compliance/certificates`, `GET /compliance/certificates/verify/:code` (público) |
| Geo | `POST/GET /geo/zones`, `GET /geo/nodes/nearby`, `GET /geo/heatmap`, `GET /geo/zones/performance`, `GET /geo/nodes/low-activity` |
| Rachas | `GET /users/:id/streak`, `GET /users/:id/streak/calendar`, `GET /streaks/leaderboard?zoneId=`, `GET /streaks/milestones`, `POST /streaks/recompute/:userId` |
| Docs | `GET /docs` (Swagger UI), `GET /docs/openapi.json`, `GET /docs/openapi.yaml` |
| Health | `GET /health` |

## Garita (caneca) ↔ nube

- **Depósito firmado:** `signature = HMAC-SHA256(llaveCaneca, depositSigningPayload(evento))` en hex, con `llaveCaneca = HMAC-SHA256(NODE_HMAC_MASTER_KEY, "node:<nodeId>")`. Por MQTT la firma es obligatoria.
- **MQTT:** `plastesoro/nodes/{id}/telemetry`, `plastesoro/nodes/{id}/deposits` (entrada) y `plastesoro/nodes/{id}/commands` (acuses `DEPOSIT_ACK`). El Worker acumula telemetría (Redis o memoria) y la escribe por lotes cada 2 s; los depósitos se procesan de a uno.
- **Cascada:** si el depósito no trae bloque, va al primer bloque abierto (de su polímero si lo hay). Al 80 % el lote se sella con precinto `PS-…`, el bloque se bloquea y se encola el despacho.
- **Despacho:** agrupa lotes sellados a ≤3 km (máx. 4 nodos). Flota propia si la organización la tiene; si no, el driver disponible más cercano a ≤10 km; si no hay, la orden queda `PENDING` hasta que un driver la acepte.

## Base de datos

Migraciones aditivas y numeradas: nunca se edita una ya aplicada; se crea `000N_*.sql` nueva. En Supabase están aplicadas 0001–0003. `0002_rachas.sql` agrega las rachas. `0003_auditoria_auth_pagos.sql` agrega:

- `trust_events`, `inspections`, `admin_actions`, `node_events` y `payout_webhook_events` (append-only);
- `node_maintenance`, `route_stops`, `alerts`, `notifications`, `verifications` (KYC), `payout_methods` y `payout_requests`;
- `users.auth_user_id`, el rol `PLATFORM_ADMIN`, la cuenta `PAGOS_EN_TRANSITO` y la organización «Plastesoro» (`is_platform`: sus nodos no se facturan);
- un CHECK de depósito aceptado completo y un trigger que valida el titular de cada cuenta del ledger.

`migrations/0001_esquema_inicial.sql` crea todo en `public` con RLS activado y sin políticas (solo el backend, dueño de las tablas, accede), revoca permisos a `anon`/`authenticated` si existen (Supabase) e instala PostGIS en `extensions` si ese schema existe. La cola de BullMQ necesita Redis con `maxmemory-policy noeviction`.

## Configuración en el panel de Supabase

1. **Authentication → Providers:** habilitar el login que se vaya a usar (correo con
   confirmación, enlace mágico o Google). **Authentication → URL Configuration:** dominios del
   front en Vercel.
2. **JWT Signing Keys:** con llaves asimétricas (ES256, por defecto en proyectos nuevos) la API solo
   necesita `SUPABASE_URL`. Si el proyecto sigue con el secreto HS256 heredado, poner
   `SUPABASE_JWT_SECRET` o migrar a llaves asimétricas.
3. **Storage:** bucket privado `kyc`. Cada persona sube solo a su carpeta y nadie lee desde el
   front; la revisión usa URLs firmadas del backend con `SUPABASE_SERVICE_ROLE_KEY`:

   ```sql
   insert into storage.buckets (id, name, public) values ('kyc', 'kyc', false) on conflict (id) do nothing;
   create policy "kyc: subir a su propia carpeta" on storage.objects for insert to authenticated
     with check (bucket_id = 'kyc' and (storage.foldername(name))[1] = (select auth.uid()::text));
   ```

4. Vincular al personal: crear la cuenta en Supabase y luego
   `PATCH /users/:id { authUserId, role, organizationId }` como `PLATFORM_ADMIN`. El primer
   `PLATFORM_ADMIN` se vincula por SQL:
   `update users set auth_user_id = '<uid>' where id = '0a000000-0000-4000-8000-000000000006'`.

## Despliegue

`render.yaml` (raíz del repo) define API + Worker con runtime Node nativo en Virginia, plan starter, y un Key Value para la cola. `preDeployCommand` corre las migraciones. Docker queda como opción futura.
