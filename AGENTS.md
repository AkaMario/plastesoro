# AGENTS.md — instrucciones para agentes de código

Proyecto **Plastesoro**: infraestructura circular de recuperación de plástico en Cartagena
(garitas IoT, escrow con ledger, logística y certificados Ley REP).

## Antes de empezar

1. Lee **[docs/CONTEXTO.md](./docs/CONTEXTO.md)** (estado, arquitectura, reglas, pendientes) y
   [docs/DECISIONES.md](./docs/DECISIONES.md).
2. Responde, comenta y documenta **en español**. Identificadores en inglés (ver D-02).
3. Si cambias algo que contradiga CONTEXTO.md, actualízalo en el mismo PR.

## Comandos

```bash
# Contratos compartidos (compilar antes que cualquier otro módulo)
npm --prefix backend/packages/contracts ci && npm --prefix backend/packages/contracts run build && npm --prefix backend/packages/contracts test

# API (Node 22 + PostgreSQL 16+/PostGIS local). Exporta SIEMPRE una base local:
export DATABASE_URL=postgresql://plastesoro:plastesoro@localhost:5432/plastesoro_test
npm --prefix backend/services/api ci
npm --prefix backend/services/api run migrate
npm --prefix backend/services/api run seed
npm --prefix backend/services/api run typecheck
npm --prefix backend/services/api test
npm --prefix backend/services/api run build

# Simulador de caneca
npm --prefix backend/simulator/edge-bin-sim ci && npm --prefix backend/simulator/edge-bin-sim test

# Validar un módulo exactamente como el CI
bash scripts/ci-validar-modulo.sh backend/services/api
```

## Reglas duras

- **Migraciones:** nunca edites una migración ya aplicada. Crea `backend/services/api/migrations/000N_<tema>.sql`
  nueva (aditiva); `npm run migrate` la registra en `public.schema_migrations`. Supabase se migra
  con `npm run migrate` usando el **Session pooler (puerto 5432)**, nunca el transaction pooler.
  Tablas nuevas: RLS activado, sin políticas y `revoke` a `anon`/`authenticated`.
- **`migrate`/`seed` leen `.env`**, que puede apuntar a Supabase: pasa `DATABASE_URL` local explícita.
  Las pruebas no deben leer `.env`.
- **Append-only:** nunca `UPDATE`/`DELETE` en `ledger_*`, `lot_events`, `rep_certificates`,
  `trust_events`, `inspections`, `admin_actions`, `node_events`, `payout_webhook_events`,
  `user_streak_achievements`, `redemptions`, `receipt_events`. Se corrige con un registro nuevo.
- **Dinero:** montos COP **enteros**, pesos en gramos. Solo `LedgerService.post()` escribe el ledger.
- **Lotes:** toda transición vía `transitionLot()` de `@plastesoro/contracts` y con fila en `lot_events`.
- **Contratos:** cambios en `backend/packages/contracts` solo **aditivos** (no renombrar ni quitar).
- **API:** `POST` idempotentes (`Idempotency-Key`); validar con zod; dueño del recurso con
  `AccessService`; acciones administrativas en `AuditService`; todo endpoint nuevo con entrada en
  `src/openapi.ts` (lo exige `test/docs.test.ts`).
- **Secretos:** no commitear `.env`; no imprimir secretos, tokens ni documentos en logs. Nunca guardar
  el número de documento completo (Ley 1581). No rotar `KYC_HASH_SALT` ni `PAYOUT_DATA_KEY` con datos.
- **Pagos:** no hay pagos reales. `PAYOUTS_LIVE_ENABLED` se queda en `false`; nada de llaves de producción.
- **Supabase:** no exponer tablas por PostgREST ni crear políticas para el front.
- **Redacción:** el despliegue es en Render con **runtime nativo de Node (Docker como opción futura)**;
  no escribas «sin Docker».

## Git

- Trabaja en una rama con prefijo (`feat/`, `fix/`, `docs/`, `ci/`, `mejoras/`, `seguridad/`) y abre PR.
  **Nunca push a `main`.** El push abre el PR solo, con la plantilla de `.github/pull_request_template.md`
  (marca exactamente un tipo de cambio).
- Ledger, FSM, esquema, auth/RBAC, pagos o despliegue → rama `seguridad/…` (Alto riesgo, merge manual).
- No borres ramas ajenas ni cambies `.github/` sin pedirlo.
