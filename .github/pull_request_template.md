## Qué cambia y por qué

<!-- Una o dos frases, en simple. -->

## Tipo de cambio (marca uno con [x])

- [ ] **Mantenimiento verificable**: documentación, CI/workflows, pruebas, refactor sin cambio funcional visible o configuración base.
- [ ] **Cambio visible en producto**: Consola B2B (`apps/web-b2b`), App Usuario/Driver/Punto 2 (`apps/mobile-ops`), Simulador de Caneca (`backend/simulator/edge-bin-sim`) o artefactos visuales.
- [ ] **Alto riesgo**: FSM del lote, Ledger Escrow / Split Payment, esquema PostgreSQL/PostGIS, autenticación/RBAC o despliegue. Necesita plan de vuelta atrás.

## Módulo afectado

<!-- Ej.: apps/web-b2b, apps/mobile-ops, backend/services/api, backend/simulator/edge-bin-sim, backend/packages/contracts, docs, .github -->

## Interruptor y vuelta atrás

- Interruptor: <!-- nombre de feature flag, o «ninguno» -->
- Cómo deshacerlo: <!-- revertir el PR / apagar el interruptor / rollback de migración -->

## Probado

<!-- Comandos y resultados reales: pruebas unitarias, lint, build, simulación o validación manual. -->

## Sin probar

<!-- Lo que falta y por qué. Si nada, escribe «nada». -->
