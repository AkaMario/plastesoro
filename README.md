# Plastesoro — Garita Circular

> **Reto 2 · Reciclo y Gano · Startup Week Cámara de Comercio de Cartagena**  
> *"Lo que el mar trae, Cartagena lo convierte en tesoro."*

**Plastesoro** es una infraestructura física y digital de economía circular (**"AWS + Rappi" del reciclaje costero**) que convierte el plástico recuperado de playas, caños y zonas turísticas de Cartagena en materia prima trazable para la industria transformadora de Mamonal y cumplimiento verificable de la **Ley REP (Resolución 1407 de 2018 y Ley 2232 de 2022)**.

---

## Ecosistema y Hardware (*Garita Circular*)

| Garita Circular (1.60 m) | Flujo Digital y Logístico |
| :---: | :---: |
| ![Garita Circular - Nodo de Captación](./docs/assets/garita-circular-nodo.jpg) | ![Garita Circular - Ecosistema](./docs/assets/garita-circular-ecosistema.jpg) |

- **Nodo inteligente anti-hurto y anti-salitre:** carcasa de ~1.60 m en plástico reciclado rotomoldeado, autonomía solar IP65, pantalla frontal con QR dinámico, cámara **Edge AI (TinyML)** + sensores de pureza, compuerta motorizada de rechazo (3–5 s), **3–4 lockers verticales en cascada** y puerta trasera con cerradura electrónica por token temporal y geocerca.
- **Consola B2B ("AWS"):** las empresas suscriben puntos de captación en el mapa, monitorean telemetría en vivo, optimizan ubicaciones con *Location Intelligence* (reubicación en 1 clic) y descargan certificados **Ley REP**.
- **Logística Híbrida Elástica ("Rappi"):** combina flota propia de la empresa (Nivel 1) con una red abierta de drivers independientes (Nivel 2) activada automáticamente mediante *batching* geoespacial al 80 % de llenado.
- **Escrow y Rentabilidad del Reciclador:** el pago queda en custodia (`EN VALIDACIÓN`) hasta la auditoría en **Punto 2**, donde un *Split Payment* atómico libera ingresos al usuario/reciclador, al driver y a la plataforma. Además, el reciclador accede a **6 fuentes de ingreso combinadas** (kilo directo, bono plástico del mar, guardián de canecas, recogida en hoteles, flete driver y tarifa de aprovechamiento del Decreto 596 de 2016).

---

## Estado Vivo del Proyecto

<!-- AUTO-README:START -->
> *Sección actualizada automáticamente por `.github/workflows/actualizar-readme.yml` en cada Pull Request.*

### Estado de módulos del monorepo

Total de archivos rastreados en el repositorio: **123**

| Módulo | Rol | Estado |
| :--- | :--- | :--- |
| `apps/web-b2b` | Consola B2B, Mapa & Location Intelligence (Next.js) | 🟡 Planificado |
| `apps/mobile-ops` | App Usuario, Driver y Operario Punto 2 (PWA / Expo) | 🟡 Planificado |
<<<<<<< HEAD
| `backend/services/api` | Backend Modular: FSM, Ledger Escrow y Batching (NestJS + PostgreSQL) | 🟡 Planificado |
| `backend/simulator/edge-bin-sim` | Simulador Edge IoT de Garita Circular (1.60 m) | 🟡 Planificado |
| `backend/packages/contracts` | Contratos TypeScript, eventos y tipos compartidos | 🟢 Activo (5 archivos) |
| `docs` | Blueprint técnico, modelo financiero, infografías y artefacto web | 🟢 Activo (7 archivos) |
| `.github/workflows` | Automatización de PRs, README y vigilancia de `main` | 🟢 Activo (6 archivos) |
=======
| `services/api` | Backend Modular: FSM, Ledger Escrow y Batching (NestJS + PostgreSQL) | 🟢 Activo (87 archivos) |
| `simulator/edge-bin-sim` | Simulador Edge IoT de Garita Circular (1.60 m) | 🟢 Activo (5 archivos) |
| `packages/contracts` | Contratos TypeScript, eventos y tipos compartidos | 🟢 Activo (5 archivos) |
| `docs` | Blueprint técnico, modelo financiero, infografías y artefacto web | 🟢 Activo (9 archivos) |
| `.github/workflows` | Automatización de PRs, README y vigilancia de `main` | 🟢 Activo (8 archivos) |
>>>>>>> 88d7105ab11abaf29e88912296b17ea8c14fb82f

### Historial automático de Pull Requests

| PR | Título | Autor | Tipo de cambio | Estado | Fecha |
| :--- | :--- | :--- | :--- | :--- | :--- |
| [#12](https://github.com/AkaMario/plastesoro/pull/12) | docs: PAGOS.md, login con supabase-js en FRONTEND.md y variables de auth y retiros | @AkaMario | Alto riesgo | 🟣 Unido | 2026-12-11 |
| [#11](https://github.com/AkaMario/plastesoro/pull/11) | docs(negocio): adoptar el Modelo C v2.2 como modelo financiero oficial | @AkaMario | Mantenimiento verificable | 🟣 Unido | 2026-12-11 |
| [#10](https://github.com/AkaMario/plastesoro/pull/10) | ci: unir solos también los cambios de automatización y corregir la falsa alarma de main | @AkaMario | Mantenimiento verificable | 🟣 Unido | 2026-12-11 |
| [#9](https://github.com/AkaMario/plastesoro/pull/9) | ci: borrar automáticamente la rama de cada PR unido (excepto main y develop) | @AkaMario | Mantenimiento verificable | 🟣 Unido | 2026-12-11 |
| [#6](https://github.com/AkaMario/plastesoro/pull/6) | feat(api): backend NestJS con FSM, ledger escrow, logística y simulador de caneca | @AkaMario | Alto riesgo | 🟣 Unido | 2026-12-11 |
| [#3](https://github.com/AkaMario/plastesoro/pull/3) | fix(ci): flujo autónomo: aprobación y unión automática, clasificación por rama y tests en Node 22 | @github-actions[bot] | Mantenimiento verificable | 🟣 Unido | 2026-12-11 |
| [#7](https://github.com/AkaMario/plastesoro/pull/7) | ci: develop entra al flujo automático, CI sin Supabase y verificación de main tras unir | @AkaMario | Mantenimiento verificable | 🟣 Unido | 2026-12-11 |
| [#4](https://github.com/AkaMario/plastesoro/pull/4) | docs: registrar que AUTO_PR_TOKEN quedó configurado | @AkaMario | Mantenimiento verificable | 🟣 Unido | 2026-12-11 |
| [#2](https://github.com/AkaMario/plastesoro/pull/2) | ci: CI por módulo con PostgreSQL, contratos compartidos y README sin choques | @github-actions[bot] | Sin clasificar | 🟣 Unido | 2026-12-11 |
| [#1](https://github.com/AkaMario/plastesoro/pull/1) | feat: configurar workflows de PR, auto-README y blueprint de Plastesoro | @DEUXMO | Mantenimiento verificable | 🟣 Unido | 2026-12-11 |
<!-- AUTO-README:END -->

---

## Documentación y Artefactos

- **[Contexto del proyecto para seguir el desarrollo (empieza aquí)](./docs/CONTEXTO.md)** · [Registro de decisiones](./docs/DECISIONES.md) · [Instrucciones para agentes de código](./AGENTS.md)
- [Arquitectura técnica, FSM, Ledger Escrow, BD y plan 48 h](./docs/ARQUITECTURA.md)
- [Propuesta de negocio, unit economics y rentabilidad del reciclador](./docs/PROPUESTA-NEGOCIO.md)
- [Artefacto web interactivo de Plastesoro (HTML)](./docs/plastesoro.html)
- [Cómo crear cada módulo del monorepo (guía para los 5 devs)](./docs/MODULOS.md)
- [Guía del frontend: pantallas, endpoints y login](./docs/FRONTEND.md)
- [Pagos a usuarios (retiros simulados y Wompi sandbox)](./docs/PAGOS.md)
- [Backend `services/api`](./services/api/README.md)

---

## Flujo de Trabajo con Pull Requests

Todo cambio al repositorio debe entrar mediante **Pull Request** hacia `main` (nunca con `push` directo a `main`):

1. Crea una rama desde `main` con prefijo (`feat/`, `fix/`, `docs/`, `ci/`, `fase*/`, `mejoras/`, `seguridad/`) o sube a **`develop`** (backend). Cada push abre o actualiza su PR hacia `main`.
2. Al subir la rama, `.github/workflows/auto-pr.yml` abre automáticamente el Pull Request usando [.github/pull_request_template.md](./.github/pull_request_template.md) *(si el repo tiene habilitado que GitHub Actions cree PRs en Settings → Actions → General)*.
3. El PR llega con el **tipo de cambio ya marcado** según el prefijo de la rama (`fix/`, `docs/`, `ci/` → Mantenimiento; `seguridad/` → Alto riesgo; el resto → Cambio visible). Si no corresponde, cámbialo editando el PR: debe quedar **exactamente un tipo de cambio** en la descripción del PR; `.github/workflows/clasificacion.yml` lo valida automáticamente.
<<<<<<< HEAD
4. `.github/workflows/ci.yml` valida scripts y artefactos y, **solo en los módulos que toca el PR**, corre `lint`, `typecheck`, `test` y `build` (si cambias `.github/`, `scripts/` o `backend/packages/contracts/`, valida todos). `backend/services/api` se prueba contra un PostgreSQL + PostGIS temporal. Mientras tanto, `.github/workflows/actualizar-readme.yml` valida y previsualiza el estado de `README.md`.
5. Cuando `CI`, `Clasificación del PR` y `Validar README en PR` pasan en verde, `.github/workflows/unir-solo.yml` (`scripts/unir-solo.sh`) **une el PR automáticamente a `main`** y dispara la actualización de **Estado Vivo del Proyecto** en `README.md`. *Antes de unirlo, el bot lo **aprueba automáticamente**. *(Solo esperan tu `Merge` manual los PR marcados como **Alto riesgo** y los que cambian las reglas del robot: `.github/` o `scripts/`.)**
=======
4. `.github/workflows/ci.yml` valida scripts y artefactos y, **solo en los módulos que toca el PR**, corre `lint`, `typecheck`, `test` y `build` (si cambias `.github/`, `scripts/` o `packages/contracts/`, valida todos). `services/api` se prueba contra un PostgreSQL + PostGIS temporal (nunca contra la base real de Supabase). Mientras tanto, `.github/workflows/actualizar-readme.yml` valida y previsualiza el estado de `README.md`.
5. Cuando `CI`, `Clasificación del PR` y `Validar README en PR` pasan en verde, `.github/workflows/unir-solo.yml` (`scripts/unir-solo.sh`) **une el PR automáticamente a `main`** y dispara la actualización de **Estado Vivo del Proyecto** en `README.md`. Antes de unirlo, el bot lo **aprueba automáticamente**. Los cambios a workflows (`.github/`) y scripts (`scripts/`) también se unen solos si pasan **Validar automatización** (`actionlint` + `shellcheck`). Solo espera tu `Merge` manual un PR marcado como **Alto riesgo** (ramas `seguridad/...`).
>>>>>>> 88d7105ab11abaf29e88912296b17ea8c14fb82f
6. `.github/workflows/vigilar-main.yml` audita `main` y abre una alerta si detecta commits que no entraron por Pull Request.
7. `.github/workflows/verificar-main.yml` espera el CI completo de `main` después de cada unión (por ejemplo, **develop → main**): si pasa, comenta ✅ en el PR; si falla, comenta ❌ y abre un issue **main roto** que se cierra solo cuando `main` vuelve a verde.
8. `.github/workflows/limpiar-ramas.yml` borra la rama de cada PR unido (nunca `main` ni `develop`). Las ramas de PR cerrados sin unir se conservan.

### Cuando varios suben cambios al mismo tiempo

- **Cada quien en su rama y su PR** (`feat/<modulo>`): los PR corren su CI en paralelo sin estorbarse, y cada uno valida solo su módulo.
- **Varios push seguidos a la misma rama:** se cancela el CI viejo y solo cuenta el del último commit.
- **Varios PR unidos casi a la vez:** la actualización del README en `main` corre de a una (grupo `readme-main`) y reintenta sobre el `main` más nuevo si alguien se adelantó.
- **Choque de archivos entre PR:** GitHub no une un PR con conflictos; `unir-solo` deja un comentario y el dueño de la rama hace `git pull origin main`, resuelve y vuelve a subir.
- **Dos PR que por separado pasan pero juntos rompen algo:** cada push a `main` vuelve a correr el CI completo, así que el error se ve enseguida en la pestaña *Actions*.

