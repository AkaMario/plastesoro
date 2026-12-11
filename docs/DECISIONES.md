# Registro de decisiones (ADR breve)

Cada entrada: fecha, decisión, motivo y alternativas descartadas. Para cambiar una decisión, agrega
una entrada nueva que la reemplace (no borres la anterior). Contexto general: [CONTEXTO.md](./CONTEXTO.md).

---

### D-01 · npm por módulo, sin pnpm ni workspaces
- **Fecha:** 2026-12-11
- **Decisión:** cada módulo (`backend/packages/contracts`, `backend/services/api`, `backend/simulator/edge-bin-sim`, `frontend`) tiene su propio `package.json` y `package-lock.json` con npm. Los contratos se instalan por ruta relativa.
- **Motivo:** el CI valida solo el módulo tocado (`scripts/ci-modulos.mjs`, `ci-validar-modulo.sh`); Render y Vercel construyen un módulo con `npm --prefix` sin herramientas extra; 5 devs con niveles distintos.
- **Descartado:** pnpm workspaces / Turborepo (un lockfile común acopla los módulos y agrega una herramienta más al CI y a Render).

### D-02 · Estados y enums en inglés; textos en español
- **Fecha:** 2026-12-11
- **Decisión:** estados de la FSM (`CAPTURED_PENDING_AUDIT`…), roles, tipos de movimiento y columnas en inglés `snake_case`; mensajes, documentación, commits y PR en español. Excepción histórica: nombres de cuentas del ledger en español (`EN_VALIDACION`, `DISPONIBLE`…).
- **Motivo:** los identificadores ya están en contratos, base y pruebas; renombrar rompe datos aplicados en Supabase.
- **Descartado:** traducir los estados (migración de datos sin beneficio).

### D-03 · Sin tabla `wallets`
- **Fecha:** 2026-12-11
- **Decisión:** el saldo se calcula desde `ledger_postings` (`GET /users/:id/wallet`). Saldo retirable = DISPONIBLE + ADELANTO.
- **Motivo:** una tabla de saldos sería una segunda fuente de verdad que se puede desincronizar del ledger append-only con hash.
- **Descartado:** `wallets` con saldo materializado (si hace falta rendimiento, usar una vista materializada derivada).

### D-04 · Sin tabla `polymer_types`
- **Fecha:** 2026-12-11
- **Decisión:** los polímeros son un CHECK (`PET`, `HDPE`, `PP`, …) y el precio vive en `tariffs`.
- **Motivo:** el catálogo es pequeño y estable; está tipado en `@plastesoro/contracts`.
- **Descartado:** tabla catálogo con FK (más joins sin beneficio hoy).

### D-05 · Sin `route_plans` (por ahora)
- **Fecha:** 2026-12-11
- **Decisión:** cada `pickup_order` tiene sus paradas en `route_stops`; el batching es geoespacial simple (≤3 km, máx. 4 nodos).
- **Motivo:** para el MVP basta; optimizar rutas necesita OSRM / OR-Tools.
- **Descartado (por ahora):** `route_plans` con optimización. Queda como pendiente.

### D-06 · Sin tabla `partners`
- **Fecha:** 2026-12-11
- **Decisión:** las empresas son `organizations` (con `uses_own_fleet`, `price_per_kg_cop`); la operación de Plastesoro es la organización con `is_platform = true`.
- **Motivo:** un solo modelo de organización para facturación, nodos, flota y RBAC.
- **Descartado:** `partners` separada (duplicaba `organizations`).

### D-07 · Render con runtime nativo de Node (Docker como opción futura)
- **Fecha:** 2026-12-11
- **Decisión:** `render.yaml` despliega API y Worker con `runtime: node` y un Key Value para Redis. La rama `ci/despliegue-render` (PR #5, con contenedores) queda descartada; no se borra.
- **Motivo:** builds más simples y rápidos; nada en el backend necesita binarios del sistema.
- **Descartado:** imagen Docker propia (se puede retomar si aparece una dependencia nativa).

### D-08 · Supabase solo como Postgres + Auth + Storage; sin PostgREST
- **Fecha:** 2026-12-11
- **Decisión:** RLS activado sin políticas y `revoke` a `anon`/`authenticated`; el front habla solo con la API NestJS. La única política es la de subida al bucket `kyc`.
- **Motivo:** las reglas de dinero (ledger, FSM) viven en la API y en triggers; exponer tablas saltaría esas reglas.
- **Descartado:** consultas directas desde el front con supabase-js a las tablas.

### D-09 · Auth implementada pero apagada
- **Fecha:** 2026-12-11
- **Decisión:** JWT de Supabase (JWKS con `jose`) + RBAC por rol de la base + HMAC por petición para canecas, detrás de `AUTH_ENABLED=false`.
- **Motivo:** el front todavía no existe; así se puede desarrollar sin login y activar después sin cambiar código.
- **Descartado:** roles en el JWT (`app_metadata`): el rol en la base se audita y cambia sin reemitir tokens.

### D-10 · Pagos solo simulados; Wompi en sandbox con bloqueo de producción
- **Fecha:** 2026-12-11
- **Decisión:** proveedor `SANDBOX` por defecto; adaptador `WOMPI` contra el sandbox de Pagos a Terceros; `PAYOUTS_LIVE_ENABLED=false` bloquea llaves y URL de producción.
- **Motivo:** no hay dinero real todavía y Wompi exige activación por el representante legal.
- **Descartado:** otras pasarelas por ahora (ver [PAGOS.md](./PAGOS.md)).

### D-11 · KYC con hash del documento (Ley 1581)
- **Fecha:** 2026-12-11
- **Decisión:** se guarda `HMAC(KYC_HASH_SALT, tipo:documento)` y los últimos 4 dígitos; destino y documento de medios de retiro cifrados con AES-256-GCM.
- **Motivo:** minimizar datos personales; permitir detectar documentos duplicados sin guardarlos.
- **Descartado:** guardar el número completo (cifrado o no).

### D-12 · Migraciones SQL propias, aditivas y numeradas
- **Fecha:** 2026-12-11
- **Decisión:** `backend/services/api/migrations/000N_*.sql` aplicadas por `scripts/migrate.mjs` y registradas en `public.schema_migrations`. Nunca se edita una migración aplicada.
- **Motivo:** control total del SQL (PostGIS, triggers append-only, RLS) y el mismo proceso en CI, local, Render (`preDeployCommand`) y Supabase.
- **Descartado:** ORM con migraciones generadas; Supabase CLI como fuente de migraciones.
