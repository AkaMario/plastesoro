# Guía para el frontend de Plastesoro

Esta guía explica qué llama cada pantalla del frontend a la API (`backend/services/api`). La arquitectura acordada es **una sola app Next.js en Vercel** con tres zonas por rol:

| Ruta | Para quién | Qué hace |
| :--- | :--- | :--- |
| `/b2b` | Empresas (B2B_ADMIN) | Mapa de nodos, telemetría, zonas, facturación y certificados Ley REP |
| `/app` | Ciudadano / reciclador (CITIZEN) | Escanear QR, billetera, racha, nodos cercanos |
| `/driver` | Driver y flota (DRIVER, FLEET_OPERATOR) | Órdenes, puerta trasera, recolección y entrega. La pantalla del Punto 2 (VALIDATOR_P2) también puede ir aquí o en `/b2b` |

> **Hoy no hay autenticación.** Todos los endpoints están abiertos y el usuario se pasa por id en la URL o en el cuerpo. Cuando llegue la autenticación (Supabase Auth + RBAC), el id vendrá del token; diseña las pantallas pensando en eso y guarda el id del usuario en un solo lugar del estado.

## 1. Levantar la API en local (3 comandos)

Necesitas Node 22 y un PostgreSQL 16 con PostGIS en `DATABASE_URL` (en `backend/services/api/.env`, a partir de `.env.example`).

```bash
npm --prefix backend/packages/contracts ci && npm --prefix backend/packages/contracts run build
cd backend/services/api && npm ci && npm run migrate && npm run seed
npm run dev            # API en http://localhost:3000
```

- Documentación interactiva (Swagger): **http://localhost:3000/docs**
- Especificación: `http://localhost:3000/docs/openapi.json` (o `.yaml`). Sirve para generar un cliente tipado, por ejemplo con `npx openapi-typescript http://localhost:3000/docs/openapi.json -o src/api/schema.ts`.
- Los tipos compartidos (estados del lote, polímeros, rachas, etc.) están en `backend/packages/contracts` y se pueden importar desde el front: `npm install ../backend/packages/contracts`.
- CORS: abierto en desarrollo (`CORS_ORIGINS=*`). En producción pon los dominios de Vercel separados por coma.

## 2. Convenciones

- **JSON** en todo. Los campos de la base llegan en `snake_case` (`trust_score`, `fill_ratio`); los resúmenes calculados en `camelCase` (`retirableCop`, `displayedDays`).
- **Dinero:** COP enteros (sin decimales). **Peso:** gramos (`weight_g`, `estimated_weight_g`) o kg cuando el campo lo dice (`kg`, `total_kg`).
- **Coordenadas:** `lat` y `lng` en grados WGS84 (Cartagena ≈ `10.42, -75.55`).
- **Fechas:** ISO 8601 en UTC. Los periodos de facturación son `YYYY-MM` y los días de racha `YYYY-MM-DD`, ambos en hora de Colombia.
- **Errores:** `{ "statusCode": 409, "message": "…", "issues": [...] }`. 400 = datos inválidos (`issues` dice qué campo), 401 = firma o token inválido o vencido, 403 = fuera de geocerca o actor equivocado, 404 = no existe, 409 = estado no permite la acción, 422 = regla de negocio (saldo insuficiente, sin sesión QR…).
- **Idempotency-Key:** en cualquier `POST` puedes mandar el encabezado `Idempotency-Key: <uuid>`. Si la red falla y reintentas con la misma llave, recibes la misma respuesta (con `Idempotent-Replay: true`) sin duplicar nada. Úsalo siempre en retiros, aceptar órdenes y auditoría.

## 3. Datos demo (seed de Cartagena)

En una base nueva, `npm run seed` crea estos IDs fijos:

| Qué | ID | Nota |
| :--- | :--- | :--- |
| Organización «Bebidas del Caribe (demo)» | `0f000000-0000-4000-8000-000000000001` | precio 2.000 COP/kg |
| Ana (CITIZEN, verificada, trust 82) | `0a000000-0000-4000-8000-000000000001` | recibe adelanto del 60 % |
| Luis (CITIZEN, trust 50) | `0a000000-0000-4000-8000-000000000002` | sin adelanto |
| Carlos (DRIVER, disponible, en el Centro) | `0a000000-0000-4000-8000-000000000003` | |
| Operaria Punto 2 (VALIDATOR_P2) | `0a000000-0000-4000-8000-000000000004` | |
| Admin Bebidas (B2B_ADMIN) | `0a000000-0000-4000-8000-000000000005` | |
| Nodo CTG-BOC-01 Bocagrande (playa ×1.25) | `0b000000-0000-4000-8000-000000000001` | |
| Nodo CTG-CAS-01 Castillogrande (playa ×1.25) | `0b000000-0000-4000-8000-000000000002` | |
| Nodo CTG-JAN-01 Caño Juan Angola (caño ×1.55) | `0b000000-0000-4000-8000-000000000003` | |
| Nodo CTG-CEN-01 Plaza de la Aduana (×1.0) | `0b000000-0000-4000-8000-000000000004` | 3 bloques |
| Nodo CTG-GET-01 Getsemaní (×1.0) | `0b000000-0000-4000-8000-000000000005` | 3 bloques |
| Nodo CTG-BOQ-01 La Boquilla (playa ×1.25) | `0b000000-0000-4000-8000-000000000006` | |

Si la base ya tenía datos de antes, los IDs pueden ser otros: búscalos con `GET /users?role=CITIZEN` y `GET /nodes`.

### Generar datos con el simulador de caneca

```bash
cd backend/simulator/edge-bin-sim && npm ci
# Ana escanea el QR del nodo del caño y deposita 30 envases (llena bloques y dispara despachos)
node src/cli.mjs --node 0b000000-0000-4000-8000-000000000003 --user 0a000000-0000-4000-8000-000000000001 --count 30 --interval 200
```

El simulador firma los depósitos con `NODE_HMAC_MASTER_KEY` (la misma de la API) y cada 3 depósitos manda telemetría. Con `--mode mqtt` usa el broker en lugar de HTTP.

## 4. Flujos por pantalla

### `/app` — Ciudadano

1. **Inicio:** `GET /users/:id/wallet` (saldos) + `GET /users/:id/streak` (racha) + `GET /geo/nodes/nearby?lat=&lng=&radiusM=2000` (nodos cercanos con `available`, `open_blocks`, `multiplier` y `distance_m`).
2. **Escanear QR:** la pantalla de la garita muestra un QR con el `token` de `GET /nodes/:id/qr` (rota cada 30 s). La app lo lee y llama `POST /nodes/qr/claim { token, userId }` → sesión de 120 s. Durante ese tiempo los depósitos de la garita se acreditan a ese usuario. Un QR sirve una sola vez (401 si se reusa o venció).
3. **Mientras deposita:** consultar `GET /deposits?userId=&limit=5` cada pocos segundos (o refrescar al cerrar la sesión). Cada depósito trae `value_cop`, `advance_cop` y su lote.
4. **Billetera:** `GET /users/:id/wallet` → `enValidacionCop` (retenido hasta auditoría), `adelantoCop`, `disponibleCop`, `retirableCop`, `deudaCop`. Historial: `GET /users/:id/ledger`. Estado de cada lote para mostrar «EN VALIDACIÓN / EN TRÁNSITO / PAGADO»: `GET /lots/:id` y el mapa `WALLET_STATUS` de `@plastesoro/contracts`.
5. **Retirar:** `POST /users/:id/payouts { amountCop }` con `Idempotency-Key`. 422 si supera lo retirable.
6. **Racha:** `GET /users/:id/streak` → `displayedDays` (lo que se muestra; 0 si se rompió), `activeToday`, `atRisk` (aún no recicla hoy), `freezesAvailable` (congeladores: 1 cada 7 días, máx. 2, cubren un día perdido), `nextMilestone` y `daysToNextMilestone`, `achievements` (insignias). Calendario: `GET /users/:id/streak/calendar?days=30`. Ranking: `GET /streaks/leaderboard?limit=20&zoneId=`. Catálogo de insignias: `GET /streaks/milestones`. La respuesta de cada depósito también trae `streak.newAchievements` para mostrar una celebración.
7. **Mapa:** `GET /geo/nodes/nearby` y `GET /geo/zones` (polígonos GeoJSON con multiplicador, para pintar zonas de mayor pago).

### `/driver` — Driver y flota

1. **Disponibilidad y GPS:** `PATCH /users/:id/availability { available: true }` y `PATCH /users/:id/location { lat, lng }` cada ~30 s mientras la app está abierta.
2. **Órdenes:** `GET /pickup-orders?driverId=:id` (asignadas) y `GET /pickup-orders?status=PENDING` (red abierta sin driver). Detalle con nodos, lotes, precintos y coordenadas: `GET /pickup-orders/:id`.
3. **Aceptar:** `POST /pickup-orders/:id/accept { driverId }`.
4. **Abrir puerta trasera** (junto al nodo): `POST /pickup-orders/:id/rear-door-token { driverId, nodeId, lat, lng }` → token de 120 s (403 si está a más de 100 m). La garita lo valida con `POST /nodes/:nodeId/rear-door/verify { token }` (un solo uso); en la demo el front puede llamar esa verificación para simular la apertura.
5. **Recoger cada saco:** escanear el precinto y `POST /lots/:id/collect { driverId, sealCode, lat, lng }` → `IN_TRANSIT`.
6. **Entregar en Punto 2:** `POST /pickup-orders/:id/deliver { driverId }` (cuando no quedan lotes por recoger). La billetera del driver (`GET /users/:id/wallet`) recibe el flete al liquidarse cada lote.

### Punto 2 — Operario (VALIDATOR_P2)

1. Lotes por auditar: `GET /lots?state=IN_TRANSIT`. Detalle con depósitos y usuarios: `GET /lots/:id`.
2. Aprobar: `POST /lots/:id/audit { validatorId, approved: true, netWeightG, purity }` → se liquida solo (split payment) y queda `SETTLED`.
3. Rechazar: `POST /lots/:id/audit { validatorId, approved: false, reason, offendingDepositIds }` → reversa; solo los infractores pierden trust (−10).
4. Si la liquidación quedó pendiente (estado `AUDITED_APPROVED`): `POST /lots/:id/settle`.

### `/b2b` — Consola de empresas

1. **Mapa y telemetría:** `GET /nodes?organizationId=` (nodos con zona y multiplicador) y `GET /nodes/:id` (bloques con `fill_ratio` y `locked`). Refrescar cada 10–30 s.
2. **Location Intelligence:** `GET /geo/heatmap?cell=0.005&days=30`, `GET /geo/zones/performance?days=30`, `GET /geo/nodes/low-activity?days=30&maxDeposits=5` (candidatos a reubicar).
3. **Nuevo nodo:** `POST /nodes { code, name, organizationId, lat, lng, blocks }` y luego `POST /nodes/:id/activate` (cargo de instalación).
4. **Zonas:** `POST /geo/zones { name, kind, area }` con polígono GeoJSON.
5. **Flota propia:** `POST /fleet-vehicles`, `GET /fleet-vehicles?organizationId=`; activar `usesOwnFleet` con `PATCH /organizations/:id`.
6. **Lotes y órdenes:** `GET /lots?nodeId=`, `GET /lots/:id/history` (trazabilidad de la FSM), `GET /pickup-orders`.
7. **Facturación:** `GET /billing/organizations/:id/summary?period=YYYY-MM` (SETUP, MONTHLY y PER_KG).
8. **Ley REP:** `POST /compliance/certificates { organizationId, period }` (uno por periodo) y `GET /compliance/certificates?organizationId=`. Página pública de verificación: `GET /compliance/certificates/verify/:code`.
9. **Auditoría del ledger:** `GET /ledger/verify` (muestra «cadena íntegra»).

## 5. Estados útiles para la UI

- Lote: `CAPTURED_PENDING_AUDIT → BLOCK_LOCKED_AWAITING_PICKUP → IN_TRANSIT → AUDITED_APPROVED → SETTLED`, o `REJECTED` / `DISPUTED`.
- Orden: `PENDING`, `ASSIGNED`, `IN_PROGRESS`, `DELIVERED`, `CANCELLED`; canal `OWN_FLEET` u `OPEN_NETWORK`.
- Nodo: `PENDING_ACTIVATION`, `ACTIVE`, `MAINTENANCE`, `INACTIVE`.
- Un bloque se sella al 80 % (`BLOCK_FILL_PICKUP_THRESHOLD`) y la cascada pasa al siguiente.

## 6. Pendiente (no lo resuelvas en el front)

- Autenticación y roles: llegarán con Supabase Auth; hoy no mandes tokens.
- Tiempo real: por ahora se consulta cada cierto tiempo (polling); más adelante habrá SSE o WebSocket.
- Bonos en dinero por racha: el campo `bonusCop` existe pero hoy siempre es 0.
