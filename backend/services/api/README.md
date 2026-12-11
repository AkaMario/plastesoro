# backend/services/api — Backend de Plastesoro

NestJS 12 (ESM) + PostgreSQL/PostGIS con SQL directo (`pg`), validación con `zod`, cola con BullMQ (Redis) e ingesta MQTT. Una sola build y dos procesos:

| Proceso | Comando | En Render |
| :--- | :--- | :--- |
| API HTTP | `npm start` (`dist/main.js`) | Web Service `plastesoro-api` |
| Worker (cola + MQTT) | `npm run start:worker` (`dist/worker.js`) | Background Worker `plastesoro-worker` |

Los endpoints están **abiertos** por ahora: `@Roles()` documenta quién debería usar cada uno y `RolesGuard` no bloquea nada con `AUTH_ENABLED=false`. Con `AUTH_ENABLED=true` falla cerrado hasta conectar la autenticación real.

## Correr en local

```bash
# 1) PostGIS 16 (o usa el de CI)
podman run -d --name plastesoro-pg -e POSTGRES_USER=plastesoro -e POSTGRES_PASSWORD=plastesoro \
  -e POSTGRES_DB=plastesoro_test -p 5432:5432 docker.io/postgis/postgis:16-3.4

# 2) Contratos compartidos
npm --prefix backend/packages/contracts ci && npm --prefix backend/packages/contracts run build

# 3) API
cd backend/services/api
cp .env.example .env
npm ci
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
| `PAYOUT` | retiro | ADELANTO positivo primero, luego DISPONIBLE · PAGOS_SALIENTES +monto |

Saldo retirable = DISPONIBLE + ADELANTO. Trust score: +1 por lote aprobado; −10 a los infractores señalados o −5 a todos si no se señalan.

## Rachas

Un día cuenta si el usuario tuvo al menos un depósito **aceptado** ese día en hora de Colombia. Día siguiente suma 1; mismo día no suma; si salta un solo día y tiene congelador (gana 1 cada 7 días de racha, máx. 2) la racha sigue; si no, vuelve a 1. Se recalcula desde `deposits` en la misma transacción del depósito (idempotente) y se guarda en `user_streaks`; los hitos (3, 7, 14, 30, 60, 100 días) quedan en `user_streak_achievements` (append-only). La racha mostrada (`displayedDays`) es 0 si ya pasó el plazo aunque no haya llegado otro depósito. Hoy las rachas no mueven dinero (`bonus_cop` reservado). Guía del frontend: `docs/FRONTEND.md`.

## FSM del lote

`CAPTURED_PENDING_AUDIT → BLOCK_LOCKED_AWAITING_PICKUP → IN_TRANSIT → AUDITED_APPROVED → SETTLED`, con salida a `REJECTED` o `DISPUTED`. Toda transición pasa por `transitionLot()` de `@plastesoro/contracts` y queda en `lot_events` (append-only).

## Endpoints

Los `POST` aceptan el encabezado `Idempotency-Key`: los reintentos con la misma llave reciben la misma respuesta (`Idempotent-Replay: true`).

| Módulo | Endpoints |
| :--- | :--- |
| Identity | `POST/GET /organizations`, `GET/PATCH /organizations/:id`, `POST/GET /users`, `GET/PATCH /users/:id`, `PATCH /users/:id/location`, `PATCH /users/:id/availability` |
| Nodes | `POST/GET /nodes`, `GET /nodes/:id`, `POST /nodes/:id/activate` (cargo SETUP), `POST /nodes/:id/status`, `GET /nodes/:id/qr` (token 30 s), `POST /nodes/qr/claim` (sesión 120 s), `POST /nodes/:id/telemetry`, `POST /nodes/:id/rear-door/verify` (un solo uso) |
| Deposits | `POST /deposits` (idempotente por `idempotencyKey`, HMAC opcional u obligatorio con `REQUIRE_SIGNED_DEPOSITS`), `GET /deposits`, `GET /deposits/:id` |
| Lotes | `GET /lots`, `GET /lots/:id`, `GET /lots/:id/history`, `POST /lots/:id/lock`, `/collect` (precinto + geocerca 100 m), `/audit`, `/settle`, `/dispute` |
| Logística | `POST /logistics/dispatch`, `GET /pickup-orders`, `GET /pickup-orders/:id`, `POST /pickup-orders/:id/accept`, `/rear-door-token` (120 s, orden + geocerca), `/deliver`, `/cancel`, `POST/GET /fleet-vehicles`, `PATCH /fleet-vehicles/:id` |
| Wallet | `GET /users/:id/wallet`, `GET /users/:id/ledger`, `POST /users/:id/payouts`, `GET /ledger/verify` |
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

`migrations/0001_esquema_inicial.sql` crea todo en `public` con RLS activado y sin políticas (solo el backend, dueño de las tablas, accede), revoca permisos a `anon`/`authenticated` si existen (Supabase) e instala PostGIS en `extensions` si ese schema existe. La cola de BullMQ necesita Redis con `maxmemory-policy noeviction`.

## Despliegue

`render.yaml` (raíz del repo) define API + Worker con runtime Node nativo en Virginia, plan starter, y un Key Value para la cola. `preDeployCommand` corre las migraciones. Docker queda como opción futura.
