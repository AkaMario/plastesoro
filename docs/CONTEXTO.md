# Contexto del proyecto Plastesoro (traspaso)

> Documento de entrada para cualquier persona o agente (Codex, Claude, un dev nuevo) que siga el
> proyecto. Estado al **2026-12-11**. Si algo aquí contradice al código, manda el código; corrige
> este archivo en el mismo PR.

Índice: [1. Qué es](#1-qué-es-plastesoro) · [2. Arquitectura](#2-arquitectura-acordada-y-estado-real) ·
[3. Monorepo](#3-mapa-del-monorepo) · [4. Módulos de la API](#4-módulos-de-servicesapi) ·
[5. Modelo de datos](#5-modelo-de-datos-por-migración) · [6. Reglas de negocio](#6-reglas-de-negocio-que-no-se-negocian) ·
[7. Supabase hoy](#7-estado-de-supabase-hoy) · [8. Variables de entorno](#8-variables-de-entorno) ·
[9. Correr y probar](#9-correr-todo-en-local-y-las-pruebas) · [10. Git y CI](#10-flujo-de-git-y-ci) ·
[11. Decisiones](#11-decisiones-tomadas) · [12. Pendientes](#12-pendientes-priorizados) ·
[13. Riesgos](#13-riesgos-conocidos) · [14. Otros documentos](#14-otros-documentos)

---

## 1. Qué es Plastesoro

**Plastesoro** (nombre oficial del proyecto y la plataforma) es una infraestructura circular de
recuperación de plástico en Cartagena. **Garita Circular** es el nombre de la caneca/nodo físico
(~1.60 m, solar, con pantalla e impresora térmica de recibos, cámara Edge AI, 3–4 bloques en
cascada y puerta trasera con token).

**Problema:** el plástico de playas, caños y zonas turísticas no llega trazado a la industria
transformadora (Mamonal) y las empresas obligadas por la **Ley REP** (Res. 1407/2018, Ley
2232/2022) no tienen evidencia verificable de aprovechamiento. Los recicladores cobran tarde y
sin trazabilidad.

**Actores y roles** (`ROLES` en `@plastesoro/contracts`):

| Rol | Quién | Ruta del front |
| :--- | :--- | :--- |
| `CITIZEN` | Ciudadano con cuenta (opcional: hoy todos depositan sin cuenta y reciben recibo) | `/app` (fuera de la navegación) |
| `DRIVER` | Driver independiente de la red abierta (Nivel 2) | `/driver` |
| `FLEET_OPERATOR` | Operador de flota propia de una empresa (Nivel 1) | `/driver` |
| `VALIDATOR_P2` | Operario del Punto 2 (pesa y audita lotes) | `/p2` |
| `B2B_ADMIN` | Empresa obligada REP que suscribe nodos | `/b2b` |
| `PLATFORM_ADMIN` | Operación Plastesoro (identidad, retiros, zonas, facturación y bitácora) | `/admin` |
| `REDEMPTION_CASHIER` | Cajero de un punto de canje (cobra recibos, entrega efectivo o bono) | `/canje` |
| `MERCHANT` | Comercio aliado (restaurante, café, tienda) que recibe bonos | `/aliado` |
| `SYSTEM_NODE` | La garita misma (firma HMAC, sin JWT) | `/garita/[nodo]` (kiosco) |

**Flujo de punta a punta (recibo impreso, sin celular ni cuenta):** la persona deposita, la
caneca firma cada evento con HMAC y la API lo suma al **recibo abierto** de la garita (asiento
`RECEIPT_HOLD`: escrow → `RECIBOS_POR_PAGAR`) → la pantalla muestra «Llevas $X» y la persona elige
**efectivo** o **bono (+20 %)** → la garita imprime el recibo `R-XXXX-XXXX` (vence en 20 días; si se
va sin elegir, a los 90 s sale como efectivo) → lo cobra en un **punto de canje** (efectivo al
instante o un bono `B-XXXX-XXXX` para comercios aliados) → al
80 % el bloque se sella en un lote con precinto `PS-…` → se despacha (flota propia o red abierta,
batching ≤3 km, máx. 4 nodos) → el driver abre la puerta trasera con token de 120 s + geocerca
100 m → entrega en Punto 2 → auditoría → `RELEASE` (split payment) o `REVERSAL`. El recibo se
paga completo e inmediato: si el lote se rechaza, el fondo de la plataforma absorbe lo ya pagado.
El flujo antiguo (QR + sesión + billetera + retiro con KYC) sigue en la API para quien tenga
cuenta, pero la garita ya no muestra QR. Detalle en la sección 6, «Recibos, canje y bonos». Modelo financiero: [PROPUESTA-NEGOCIO.md](./PROPUESTA-NEGOCIO.md)
(Modelo C v2.2).

## 2. Arquitectura acordada y estado real

Diagrama oficial (FigJam): https://www.figma.com/board/1zeNsobnpiIu2xGBdIqnOq

| Pieza | Acordado | Estado real hoy |
| :--- | :--- | :--- |
| Front | Una app Next.js en **Vercel** con rutas por rol | Intro y zonas `/app`, `/driver`, `/b2b`, `/p2` y `/admin` en `frontend/` (Next.js 16) (ver [FRONTEND.md](./FRONTEND.md)) |
| API | NestJS 12 (ESM) en **Render**, Web Service `plastesoro-api` | Código completo en `backend/services/api`; `render.yaml` listo; **no desplegado** |
| Worker | Mismo build, Background Worker `plastesoro-worker` (cola BullMQ + ingesta MQTT) | Código listo; no desplegado |
| Runtime | **Runtime nativo de Node** en Render (Docker como opción futura) | `render.yaml` con `runtime: node` |
| Base de datos | **Supabase** Postgres 17 + PostGIS (schema `extensions`) + Storage. Proyecto ref `rhedtnyqcxxiuykiwvvo`, región `us-east-1` | Migraciones 0001–0003 aplicadas, seed cargado |
| Cola / caché | Redis = **Render Key Value** `plastesoro-redis` (`noeviction`) | Definido en `render.yaml`. Sin `REDIS_URL` la cola corre en línea |
| IoT | Canecas Raspberry Pi + SIM IoT **LTE-M** → broker MQTT administrado (**EMQX o HiveMQ**) por **TLS 8883**, certificado por caneca y **firma HMAC** en eventos de dinero | Worker ya suscribe tópicos y exige HMAC; falta broker real y certificados. Hoy se usa `backend/simulator/edge-bin-sim` |
| Auth | Supabase Auth (JWT) + RBAC en la API; HMAC por petición para canecas | Implementado y probado, **apagado** (`AUTH_ENABLED=false`) |
| Pagos | Retiros a Nequi/Daviplata/banco vía Wompi Pagos a Terceros | Solo **simulados** (`SANDBOX`); adaptador Wompi sandbox con bloqueo de producción |

## 3. Mapa del monorepo

No hay `package.json` en la raíz: **cada módulo es independiente y usa npm** (`package-lock.json`
propio). El CI detecta módulos por su `package.json`.

```
backend/packages/contracts/      Tipos y reglas compartidas (TS ESM): FSM del lote, roles, cuentas y
                         movimientos del ledger, estados de retiro/KYC, payloads de firma HMAC.
                         src/index.ts (todo) · test/ (10 pruebas)
backend/services/api/            Backend NestJS + Worker. migrations/ · seeds/cartagena.sql ·
                         scripts/{migrate,seed,db-check}.mjs · src/ · test/ (34 pruebas)
backend/simulator/edge-bin-sim/  Simulador de la garita (Node .mjs): QR, depósitos firmados, telemetría
                         por HTTP o MQTT. src/{lib,cli}.mjs · test/ (5 pruebas)
frontend/                Next.js 16 en Vercel: intro 3D y zonas /app, /driver, /b2b
blender/                 Modelo 3D de la caneca (.blend), script de horneado y renders
docs/                    Esta documentación
scripts/                 CI: ci-modulos.mjs, ci-validar-modulo.sh, unir-solo.sh, actualizar-readme.mjs
.github/                 Workflows (auto-PR, CI, clasificación, unir solo, README, vigilancia de main)
render.yaml              Blueprint de Render (API + Worker + Key Value)
```

Para usar los contratos desde un módulo: `npm install ../../packages/contracts` y compilarlos antes
(`npm --prefix backend/packages/contracts run build`).

## 4. Módulos de `backend/services/api`

Todo bajo `backend/services/api/src/`. Cada módulo tiene `*.module.ts`, `*.controller.ts`, `*.service.ts`.
SQL directo con `pg` (sin ORM); validación con `zod` (`common/zod.ts`).

| Módulo | Qué hace |
| :--- | :--- |
| `common/` | `db.service.ts` (pool y `tx()`), `config.ts` (env + `checkSecrets()`), `auth.service.ts` (JWT Supabase y HMAC de canecas), `roles.ts` (`RolesGuard`, `@Roles`, `@Public`, `@NodeAccess`, `@AllowUnlinked`), `access.service.ts` (dueño del recurso), `request-context.ts` + `context.interceptor.ts` (principal en AsyncLocalStorage), `audit.service.ts` (`admin_actions`), `notifications.service.ts` (avisos y alertas), `crypto.ts` (AES-256-GCM, hash de documento), `tokens.service.ts` (QR, puerta trasera, `used_tokens`), `idempotency.interceptor.ts`, `queue.service.ts` (BullMQ o en línea), `errors.filter.ts` |
| `identity/` | Organizaciones, usuarios, `/auth/me`, `/auth/link`, trust score y `trust_events` |
| `nodes/` | Garitas: alta, activación (cargo SETUP), QR, sesión, telemetría, puerta trasera, `node_events`, mantenimiento, alerta de batería baja (<20 %) |
| `deposits/` | Depósito idempotente y firmado → `HOLD`/`ADVANCE`, cascada de bloques, sellado al 80 %, rachas |
| `lots/` | FSM del lote: lock, collect (precinto + geocerca), audit (`inspections`), settle, dispute, reinspección |
| `logistics/` | Despacho/batching, `pickup_orders`, `route_stops`, flota propia, token de puerta trasera |
| `ledger/` | `LedgerService.post()` (único punto que escribe dinero), billetera, verificación de la cadena |
| `kyc/` | `verifications`: alta, revisión única, URL firmada del documento (bucket privado `kyc`) |
| `payouts/` | Medios de retiro cifrados, solicitudes, envío por cola, webhooks, proveedores `providers.ts` (SANDBOX, WOMPI) |
| `notifications/` | Endpoints de avisos, alertas y bitácora `admin_actions` |
| `billing/` | Cargos mensuales a organizaciones (no factura a la org de plataforma) |
| `compliance/` | Certificados Ley REP (`rep_certificates`, inmutables) y verificación pública por código |
| `geo/` | Zonas PostGIS, nodos cercanos, heatmap, rendimiento por zona, nodos de baja actividad |
| `streaks/` | Rachas diarias (hora Colombia), congeladores, hitos y leaderboard |
| `health/` | `GET /health` (incluye proveedor de pagos y modo) |
| `worker/` + `worker.ts` | Procesos de cola (despacho, `payout-submit`) e ingesta MQTT |
| `openapi.ts` | Catálogo `OPS` para Swagger (`/docs`). **Todo endpoint nuevo necesita entrada aquí** (lo valida `test/docs.test.ts`) |

Endpoints completos: [backend/services/api/README.md](../backend/services/api/README.md#endpoints) y Swagger local
en http://localhost:3000/docs.

## 5. Modelo de datos por migración

Todas en `public`, con **RLS activado y sin políticas** y `revoke` a `anon`/`authenticated`.

**0001_esquema_inicial.sql:** `organizations`, `users`, `zones` (PostGIS, multiplicador),
`nodes`, `node_blocks`, `node_sessions`, `block_telemetry`, `fleet_vehicles`, `pickup_orders`,
`lots`, `lot_events`, `tariffs`, `deposits`, `accounts`, `ledger_transactions`, `ledger_postings`,
`billing_charges`, `rep_certificates`, `used_tokens`, `idempotency_keys`, más los triggers del
ledger (suma cero, append-only, hash).

**0002_rachas.sql:** `streak_milestones`, `user_streaks`, `user_streak_achievements`.

**0003_auditoria_auth_pagos.sql:** `trust_events`, `inspections`, `admin_actions`, `node_events`,
`node_maintenance`, `route_stops`, `alerts`, `notifications`, `verifications`, `payout_methods`,
`payout_requests`, `payout_webhook_events`; `users.auth_user_id`; rol `PLATFORM_ADMIN`;
`organizations.is_platform` + org «Plastesoro» (`00000000-0000-4000-8000-000000000001`); cuenta
`PAGOS_EN_TRANSITO`; trigger que valida el titular de cada cuenta; CHECK de depósito aceptado
completo.

**0004_recibos_canje_bonos.sql:** roles `REDEMPTION_CASHIER` y `MERCHANT`; `redemption_points`
y `merchants` (PostGIS); `users.redemption_point_id` y `users.merchant_id`; `receipts` (uno
`OPEN` por garita), `deposits.receipt_id` (un depósito aceptado tiene usuario **o** recibo),
`redemptions`, `vouchers`, `receipt_events`; cuentas `RECIBOS_POR_PAGAR` y `BONOS_POR_REDIMIR` y
los tipos de asiento `RECEIPT_*`/`VOUCHER_*`.

**Append-only** (triggers prohíben UPDATE/DELETE/TRUNCATE): `ledger_transactions`,
`ledger_postings`, `lot_events`, `rep_certificates`, `user_streak_achievements`, `trust_events`,
`inspections`, `admin_actions`, `node_events`, `payout_webhook_events`, `redemptions`,
`receipt_events`. Los cambios se corrigen con
un asiento o evento nuevo, nunca editando.

## 6. Reglas de negocio que no se negocian

### FSM del lote (`LOT_TRANSITIONS` en contracts)

```
CAPTURED_PENDING_AUDIT → BLOCK_LOCKED_AWAITING_PICKUP → IN_TRANSIT → AUDITED_APPROVED → SETTLED
cualquiera de los tres primeros → REJECTED | DISPUTED
DISPUTED → AUDITED_APPROVED | REJECTED   (reinspección)
```

Toda transición pasa por `transitionLot()` de `@plastesoro/contracts` y deja fila en `lot_events`.

### Ledger (doble entrada, append-only, hash encadenado)

Montos en **COP enteros**, pesos en **gramos**. Cada asiento suma cero, tiene ≥2 líneas,
`prev_hash`/`hash` sha256 serializados con `pg_advisory_xact_lock`. Solo `LedgerService.post()`
escribe. v = kg × tarifa del polímero × multiplicador de zona; h = valor retenido; a = adelanto.

| Movimiento | Cuándo | Asientos |
| :--- | :--- | :--- |
| `HOLD` | depósito aceptado | ESCROW_FONDEO −v · EN_VALIDACION +v |
| `ADVANCE` | usuario verificado con trust ≥ 70 | EN_VALIDACION −0.6v · ADELANTO +0.6v |
| `RELEASE` | auditoría aprobada (split) | EN_VALIDACION −(h−a), ADELANTO −a, DISPONIBLE +h·min(1, auditado/estimado); ESCROW_FONDEO +Σh; driver DISPONIBLE +kg×300 (red abierta); org POR_COBRAR −kg×precio; INGRESOS = resto |
| `REVERSAL` | auditoría rechazada | EN_VALIDACION −(h−a), ADELANTO −a, ESCROW_FONDEO +h |
| `PAYOUT` | solicitud de retiro | ADELANTO (primero) y DISPONIBLE −monto · PAGOS_EN_TRANSITO +monto |
| `PAYOUT_SETTLED` | pasarela confirma | PAGOS_EN_TRANSITO −monto · PAGOS_SALIENTES +monto |
| `PAYOUT_REVERSAL` | falla o se cancela | PAGOS_EN_TRANSITO −monto · vuelve a las cuentas del usuario |

**Saldo retirable = DISPONIBLE + ADELANTO.** No hay tabla `wallets`: la billetera se calcula desde
`ledger_postings`. `GET /ledger/verify` recalcula la cadena.

### Trust score, rachas

- Trust: +1 por lote aprobado; −10 a infractores señalados o −5 a todos si no se señalan. Cada
  cambio va a `trust_events`; `POST /users/:id/trust/recompute` lo reconstruye.
- Rachas: un día cuenta con ≥1 depósito aceptado en hora de Colombia; congelador cada 7 días
  (máx. 2); hitos 3/7/14/30/60/100. **No mueven dinero** (`bonus_cop` = 0).

### KYC (Ley 1581 de 2012)

Nunca se guarda el número de documento completo: `document_hash = HMAC(KYC_HASH_SALT,
"<tipo>:<normalizado>")` + `last4`. Un hash aprobado es único por tipo. La revisión es única
(trigger). Fotos en bucket privado `kyc`, carpeta `<auth uid>/`, leídas solo con URL firmada del
backend.

### Retiros (payouts) — ver [PAGOS.md](./PAGOS.md)

`REQUESTED → PROCESSING → PAID | FAILED`, o `CANCELLED`. Exigen KYC `APPROVED` y que el titular
del medio coincida con el hash del KYC. Destino y documento cifrados con AES-256-GCM
(`PAYOUT_DATA_KEY`). Mínimo `PAYOUT_MIN_COP` (10 000). La cola `payout-submit` usa el id del
retiro como idempotency-key del proveedor. Webhook `POST /payouts/webhook/:provider` deduplicado
en `payout_webhook_events`.

- `SANDBOX` (por defecto): interno, sin red; firma `x-sandbox-signature`; un destino que termina en
  `0000` falla; `PAYOUT_SANDBOX_AUTO_COMPLETE` opcional.
- `WOMPI`: adaptador al **sandbox** de Wompi Pagos a Terceros. Si detecta llaves o URL de
  producción lanza `LivePayoutsBlockedError` y la API no arranca, salvo `PAYOUTS_LIVE_ENABLED=true` (**no se activa**).

### Recibos, canje y bonos (`src/receipts/`)

- **Recibo** (`receipts`): los depósitos aceptados sin usuario van al recibo `OPEN` de la garita
  (`ReceiptsService.openFor`/`addDeposit`). Cada uno asienta `RECEIPT_HOLD` (escrow →
  `RECIBOS_POR_PAGAR`), así el `RELEASE`/`REVERSAL` del lote descuenta lo ya comprometido.
  `POST /nodes/:id/receipt/close {choice: CASH|VOUCHER}` lo emite (`ISSUED`, vence en
  `RECEIPT_TTL_DAYS`=20). Tras `RECEIPT_IDLE_SECONDS`=90 sin depósitos se emite solo como `CASH`.
- **Código:** `R-XXXX-XXXX` / `B-XXXX-XXXX` (`formatReceiptCode`, alfabeto sin 0/O/1/I). Se imprime
  en Code 39 (lo lee cualquier lector de caja); no hay QR.
- **Canje** (`POST /receipts/redeem {codes[]}`, `REDEMPTION_CASHIER`): todo o nada. Los `CASH` se
  pagan en caja (`RECEIPT_REDEEMED` → `PAGOS_SALIENTES`); los `VOUCHER` se juntan en **un** bono
  que vale `voucherValue(base)` = base × 1,2 (`RECEIPT_REDEEMED` → `BONOS_POR_REDIMIR`).
- **Bono** (`POST /vouchers/:code/redeem`, `MERCHANT`): Plastesoro le debe al comercio el valor
  base (`VOUCHER_REDEEMED`); el 20 % extra lo pone el comercio como aliado.
- **Vencimiento:** recibos y bonos sin cobrar a los 20 días vuelven a `INGRESOS`
  (`RECEIPT_EXPIRED`/`VOUCHER_EXPIRED`), al consultarlos o con `POST /receipts/expire`.
- Cajero y comercio salen del token (`users.redemption_point_id` / `merchant_id`); con
  `AUTH_ENABLED=false` se aceptan `cashierId`/`pointId`/`merchantId` en el cuerpo.
- Públicos: `GET /receipts/:code`, `GET /vouchers/:code`, `GET /redemption-points`, `GET /merchants`.

### Auth + RBAC

`AUTH_ENABLED=false` (hoy): todo abierto con principal `open`. Con `true`:
- Personas: `Authorization: Bearer <JWT de Supabase>` verificado con `jose` contra el JWKS
  (`${SUPABASE_URL}/auth/v1/.well-known/jwks.json`, issuer `${SUPABASE_URL}/auth/v1`, audience
  `authenticated`); HS256 opcional con `SUPABASE_JWT_SECRET`. El rol sale de `users`
  (`auth_user_id = sub`). `POST /auth/link` crea el perfil `CITIZEN`. El personal (driver, P2,
  empresa, cajero, comercio, operación) recibe su cuenta con `npm run auth:usuarios`
  (`scripts/crear-usuarios-auth.mjs`): crea en Supabase Auth una cuenta confirmada por cada perfil
  con correo y sin login, la vincula y deja las contraseñas en `usuarios-demo.local.txt`
  (ignorado por git). Necesita `SUPABASE_SERVICE_ROLE_KEY` solo en el entorno del backend.
- Front: con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `/entrar` pide correo y
  contraseña (GoTrue REST, sin SDK) y el perfil sale de `GET /auth/me`; sin ellas, modo demo.
- La pantalla de la garita llama a la API por `/api/garita` (ruta de Next que firma con
  `NODE_HMAC_MASTER_KEY` del servidor; la llave nunca llega al navegador).
- Canecas: `x-node-id`, `x-node-timestamp`, `x-node-signature` (HMAC de
  `nodeRequestSigningPayload`), un solo uso, ±300 s. Solo en rutas `@Roles('SYSTEM_NODE')` o
  `@NodeAccess()`.
- `PLATFORM_ADMIN` pasa todo `@Roles`. Dueño del recurso: `AccessService`.
- En producción con auth activa, la API no arranca si algún secreto tiene el valor de desarrollo.

## 7. Estado de Supabase hoy

- Proyecto `rhedtnyqcxxiuykiwvvo` (us-east-1), Postgres 17, PostGIS en `extensions`.
- Migraciones **0001, 0002 y 0003 aplicadas** y registradas en `public.schema_migrations`.
  **0004 (recibos) pendiente de aplicar** con `npm run migrate` + `npm run seed` (Session pooler).
- Seed `seeds/cartagena.sql` cargado con IDs fijos:

| Qué | ID |
| :--- | :--- |
| Org demo «Bebidas del Caribe» | `0f000000-0000-4000-8000-000000000001` |
| Org plataforma «Plastesoro» | `00000000-0000-4000-8000-000000000001` |
| Ana (CITIZEN, trust 82, verificada) | `0a000000-0000-4000-8000-000000000001` |
| Luis (CITIZEN, trust 50) | `0a000000-0000-4000-8000-000000000002` |
| Carlos (DRIVER) | `0a000000-0000-4000-8000-000000000003` |
| Operaria Punto 2 (VALIDATOR_P2) | `0a000000-0000-4000-8000-000000000004` |
| Admin Bebidas (B2B_ADMIN) | `0a000000-0000-4000-8000-000000000005` |
| Operación (PLATFORM_ADMIN) | `0a000000-0000-4000-8000-000000000006` |
| Cajera Punto Centro (REDEMPTION_CASHIER), `canje@demo.plastesoro.co` | `0a000000-0000-4000-8000-000000000007` |
| Fritos de la Esquina (MERCHANT), `aliado@demo.plastesoro.co` | `0a000000-0000-4000-8000-000000000008` |
| 6 puntos de canje (Bocagrande, Centro, Getsemaní, Manga, Juan Angola, La Boquilla) | `0d000000-0000-4000-8000-00000000000{1..6}` |
| 5 comercios aliados de demo (nombres ficticios) | `0e000000-0000-4000-8000-00000000000{1..5}` |
| Nodos `CTG-BOC-01` … `CTG-BOQ-01` | `0b000000-0000-4000-8000-00000000000{1..6}` |

- **RLS activo sin políticas: solo el backend (dueño de las tablas) accede.** Nunca exponer tablas
  por PostgREST ni crear políticas para `anon`/`authenticated`; el front habla solo con la API.
  La única política prevista es la de Storage del bucket `kyc` (SQL en backend/services/api/README.md).
- Falta en el panel: proveedores de Auth, URLs de Vercel, bucket `kyc`, vincular el primer
  `PLATFORM_ADMIN` (`update users set auth_user_id = '<uid>' where id = '0a…06'`).
- Conexión: **Session pooler (puerto 5432)** o directa; nunca el transaction pooler (6543).

## 8. Variables de entorno

Referencia completa: [backend/services/api/.env.example](../backend/services/api/.env.example). En Render se
cargan en el Blueprint (`render.yaml`, `sync: false` para secretos). `.env` nunca se commitea.

| Variable | Notas |
| :--- | :--- |
| `DATABASE_URL`, `DATABASE_SSL` | Supabase por Session pooler |
| `REDIS_URL` | Render Key Value; sin ella la cola va en línea |
| `MQTT_URL`, `MQTT_USERNAME`, `MQTT_PASSWORD` | Solo el Worker |
| `AUTH_ENABLED`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `KYC_BUCKET` | Auth y Storage (service role solo backend) |
| `TOKEN_SECRET` | QR y puerta trasera. Rotable (invalida tokens vivos de segundos) |
| `NODE_HMAC_MASTER_KEY` | Deriva la llave de cada caneca. Rotarla exige reprovisionar todas las canecas |
| **`KYC_HASH_SALT`** | **No rotar con datos**: rompe la unicidad y búsqueda de documentos |
| **`PAYOUT_DATA_KEY`** | **No rotar con datos**: los medios de retiro cifrados quedan ilegibles |
| `PAYOUT_PROVIDER`, `PAYOUT_MIN_COP`, `PAYOUTS_LIVE_ENABLED=false`, `PAYOUT_SANDBOX_*`, `WOMPI_PAYOUTS_*` | Retiros |
| `REQUIRE_SIGNED_DEPOSITS` | `true` en producción |

## 9. Correr todo en local y las pruebas

Requisitos: Node 22, PostgreSQL 16+ con PostGIS (por ejemplo con podman:
`docker.io/postgis/postgis:16-3.4`).

```bash
npm --prefix backend/packages/contracts ci && npm --prefix backend/packages/contracts run build
cd backend/services/api && cp .env.example .env && npm ci
# ¡Ojo! migrate/seed leen .env. Si .env apunta a Supabase, pasa DATABASE_URL local explícita:
DATABASE_URL=postgresql://plastesoro:plastesoro@localhost:5432/plastesoro_test npm run migrate
DATABASE_URL=postgresql://plastesoro:plastesoro@localhost:5432/plastesoro_test npm run seed
npm run dev                       # http://localhost:3000/docs
DATABASE_URL=postgresql://plastesoro:plastesoro@localhost:5432/plastesoro_test npm test
cd ../../simulator/edge-bin-sim && npm ci && npm test
node src/cli.mjs --node 0b000000-0000-4000-8000-000000000003 --user 0a000000-0000-4000-8000-000000000001
```

Validar un módulo igual que el CI (desde la raíz): `bash scripts/ci-validar-modulo.sh backend/services/api`
(con `DATABASE_URL` local exportada). Las pruebas **no leen `.env`**.

## 10. Flujo de Git y CI

- `main` es protegida: **nunca push directo**. Todo entra por PR.
- Ramas con prefijo: `feat/`, `fix/`, `docs/`, `ci/`, `mejoras/`, `fase*/`, `agente/`,
  `seguridad/`, más `develop`. Cada push abre/actualiza su PR hacia `main` (`auto-pr.yml`).
- El PR lleva la plantilla `.github/pull_request_template.md` con **exactamente un** tipo:
  Mantenimiento verificable (`fix/`, `docs/`, `ci/`), Cambio visible (resto) o **Alto riesgo**
  (`seguridad/`). `clasificacion.yml` lo valida.
- `ci.yml` valida solo los módulos tocados (todos si cambia `.github/`, `scripts/` o
  `backend/packages/contracts/`); `backend/services/api` corre contra un PostGIS temporal, nunca Supabase.
- `unir-solo.yml` aprueba y une solo cuando todo está verde, **excepto Alto riesgo** (merge
  manual). Pagos, ledger, FSM, esquema, auth → rama `seguridad/`.
- `develop` es la rama de integración del backend; hoy está igual a `main`.
- `limpiar-ramas.yml` borra ramas unidas (nunca `main`/`develop`); `verificar-main.yml` y
  `vigilar-main.yml` vigilan `main`.

## 11. Decisiones tomadas

Resumen; detalle con motivos y alternativas en [DECISIONES.md](./DECISIONES.md).

- npm por módulo, no pnpm ni workspaces.
- Estados de la FSM y enums en inglés; textos, docs y commits en español.
- Sin tabla `wallets` (saldo derivado del ledger), sin `polymer_types` (CHECK + `tariffs`), sin
  `route_plans` (por ahora `route_stops`), sin `partners` (las empresas son `organizations`).
- Render con runtime nativo de Node (Docker como opción futura); la rama `ci/despliegue-render`
  (PR #5, con contenedores) quedó descartada.
- Auth implementada pero apagada; pagos solo simulados.

## 12. Pendientes priorizados

1. **Frontend** `frontend` (Next.js, Vercel): validar el despliegue de las zonas por rol siguiendo
   [FRONTEND.md](./FRONTEND.md).
2. **Activar auth y login:** aplicar 0004 + seed, `npm run auth:usuarios` (con
   `SUPABASE_SERVICE_ROLE_KEY`), poner `NEXT_PUBLIC_SUPABASE_*` y `NODE_HMAC_MASTER_KEY` en el
   front, URLs de Vercel en Supabase y luego `AUTH_ENABLED=true` en Render. El login del front ya
   está hecho.
2b. **Recibos:** liquidación periódica a comercios aliados (hoy queda el saldo en el ledger, sin
   pago), cuadre de caja del punto de canje contra un fondo asignado y reimpresión controlada.
3. **Desplegar en Render** con el Blueprint `render.yaml`: cargar secretos (generados nuevos, no
   los de desarrollo), `DATABASE_URL` del Session pooler, `REQUIRE_SIGNED_DEPOSITS=true`.
4. **Bucket `kyc`** privado y su política de Storage.
5. **Wompi Pagos a Terceros:** activación por el representante legal; confirmar cómo se envían
   Nequi y Daviplata (`WOMPI_PAYOUTS_BANK_ID_*`). Probar solo en sandbox.
6. **MQTT real:** broker administrado (EMQX/HiveMQ) con TLS 8883, certificado por caneca y ACL por
   tópico; aprovisionamiento de la llave HMAC por caneca.
7. **Push notifications** (hoy `notifications` se consulta por polling) y tiempo real (SSE/WS).
8. **`route_plans`** con OSRM / OR-Tools para optimizar rutas multi-parada.
9. **Certificado REP:** hoy es inmutable y no se actualiza tras emitirse; definir cómo emitir uno
   complementario/correctivo.
10. **Bono de rachas en dinero** (`bonus_cop`), pasando por el ledger con un movimiento nuevo.

## 13. Riesgos conocidos

- `npm run migrate`/`seed` leen `.env`; si apunta a Supabase, migran producción sin querer.
- Rotar `KYC_HASH_SALT` o `PAYOUT_DATA_KEY` con datos existentes los inutiliza.
- Con `AUTH_ENABLED=false` la API desplegada queda abierta: no publicarla con datos reales así.
- El mapeo Nequi/Daviplata en Wompi no está confirmado.
- El adelanto (`ADVANCE`) ya retirado queda como deuda si el lote se rechaza; no hay cobro aún.
- Polígonos de zonas del seed son aproximados (demo).
- La cola necesita Redis con `maxmemory-policy noeviction`.
- Los workflows de unión automática dependen de `AUTO_PR_TOKEN`; si expira, los PR no se unen solos.

## 14. Otros documentos

- [HOJA-DE-RUTA.md](./HOJA-DE-RUTA.md) — todo lo que falta (front, back, tareas manuales y demo), con su estado.
- [ARQUITECTURA.md](./ARQUITECTURA.md) — visión técnica, hardware, logística, plan MVP.
- [MODULOS.md](./MODULOS.md) — cómo crear un módulo del monorepo.
- [FRONTEND.md](./FRONTEND.md) — qué endpoint usa cada pantalla, login, datos demo.
- [PAGOS.md](./PAGOS.md) — retiros, proveedores, Wompi.
- [DECISIONES.md](./DECISIONES.md) — registro de decisiones.
- [PROPUESTA-NEGOCIO.md](./PROPUESTA-NEGOCIO.md) — modelo de negocio (Modelo C v2.2).
- [backend/services/api/README.md](../backend/services/api/README.md) — detalle del backend y panel de Supabase.
- [AGENTS.md](../AGENTS.md) — reglas para agentes de código.
