# Cómo crear cada módulo del monorepo

> Contexto general, reglas y pendientes: [CONTEXTO.md](./CONTEXTO.md). Instrucciones para agentes: [AGENTS.md](../AGENTS.md).

Cada módulo es una carpeta con su propio `package.json`. Apenas exista ese archivo, el CI lo detecta solo y corre en él `lint`, `typecheck`, `test` y `build` (solo los scripts que existan). En un Pull Request solo se valida el módulo que tocaste.

El backend vive en `backend/` (`backend/services/api`, `backend/packages/contracts`, `backend/simulator/edge-bin-sim`) y el frontend en `frontend/`. Todos ya existen (ver más abajo cómo correrlos).

**Frontend:** la arquitectura acordada es una sola app Next.js en Vercel con rutas por rol (`/b2b`, `/app`, `/driver`). Vive en `frontend/` (ya tiene la intro). Qué endpoint llama cada pantalla, IDs demo y cómo generar datos: [docs/FRONTEND.md](./FRONTEND.md). Swagger de la API local: http://localhost:3000/docs.

## Pasos para cada dev

```bash
git checkout main && git pull
git checkout -b feat/<tu-modulo>
# ejecuta el comando de tu módulo (abajo)
git add . && git commit -m "feat(<tu-modulo>): estructura inicial"
git push -u origin feat/<tu-modulo>   # el PR se abre solo
```

## Comandos por módulo

| Módulo | Responsable | Comando (desde la raíz del repo) |
| :--- | :--- | :--- |
| `frontend` | Frontend (Next.js con intro, `/b2b`, `/app`, `/driver`) | **Ya existe**. `npm --prefix frontend ci && npm --prefix frontend run dev` (http://localhost:3001) |
| `backend/services/api` | Backend y datos | **Ya existe** (NestJS 12 + PostgreSQL/PostGIS). Ver [backend/services/api/README.md](../backend/services/api/README.md) |
| `backend/simulator/edge-bin-sim` | IoT y Simulador | **Ya existe**. `node src/cli.mjs --node <id> [--user <id>] [--mode http\|mqtt]` |

Si algún generador crea una carpeta `.git` dentro del módulo, bórrala: el repositorio es uno solo.

## Usar los contratos compartidos

`backend/packages/contracts` tiene los estados del lote (FSM), los movimientos del ledger, los roles y los eventos de la garita. Para usarlo desde un módulo:

```bash
npm install ../../packages/contracts      # desde apps/<x>, services/<x> o simulator/<x>
```

```ts
import { transitionLot, shouldDispatchPickup, type DepositEvent } from '@plastesoro/contracts';
```

Antes de usarlo en local, compílalo una vez: `npm --prefix backend/packages/contracts install && npm --prefix backend/packages/contracts run build`. El CI lo compila solo.

Si cambias `backend/packages/contracts`, el CI valida **todos** los módulos, porque todos dependen de él.

## Correr backend/services/api y el simulador en local

```bash
npm --prefix backend/packages/contracts ci && npm --prefix backend/packages/contracts run build
cd backend/services/api
cp .env.example .env          # ajusta DATABASE_URL a una base LOCAL (PostgreSQL 16+ con PostGIS), nunca Supabase
npm ci
npm run migrate               # aplica migrations/*.sql
npm run seed                  # zonas, nodos y usuarios demo de Cartagena
npm run build && npm start    # API HTTP (dist/main.js)
npm run start:worker          # Worker: cola BullMQ (REDIS_URL) e ingesta MQTT (MQTT_URL)
npm test                      # pruebas de integración contra DATABASE_URL

cd ../../simulator/edge-bin-sim && npm ci
node src/cli.mjs --node <id-del-nodo> --user <id-del-usuario> --api http://localhost:3000
```

Sin `REDIS_URL` la cola corre en línea dentro de la API. El simulador firma los depósitos con `NODE_HMAC_MASTER_KEY` (la misma de la API).

## backend/services/api y la base de datos

En CI, `backend/services/api` corre con un PostgreSQL 16 + PostGIS de prueba y recibe la variable:

```
DATABASE_URL=postgresql://plastesoro:plastesoro@localhost:5432/plastesoro_test
```

Si el módulo tiene un script `migrate` en su `package.json`, el CI lo corre antes de los tests. Un PR con migraciones se une solo si pasa el CI. Nunca edites una migración ya aplicada: crea `backend/services/api/migrations/000N_*.sql` nueva. Si el cambio es delicado (pagos, esquema de datos, auth), usa una rama `seguridad/...`: queda marcado como **Alto riesgo** y espera un «Merge» manual.

## Configuración única del repo (la hace Mario, dueño del repo)

Para que todo sea autónomo, sin pulsar «Approve and run», «Approve» ni «Merge»:

1. **Colaboradores:** Settings → Collaborators → agregar a los 5 con permiso *Write*. Todos suben ramas al repo, no a forks.
2. **Permitir que Actions apruebe PRs:** Settings → Actions → General → *Workflow permissions* → marcar **Allow GitHub Actions to create and approve pull requests**. *(Ya está activo: el PR #2 lo abrió el bot.)*
3. **Secret `AUTO_PR_TOKEN`:** crear un *fine-grained token* en GitHub → Settings → Developer settings → Personal access tokens, solo para `AkaMario/plastesoro`, con permisos **Contents: Read and write**, **Pull requests: Read and write** y **Workflows: Read and write**. Guardarlo en el repo en Settings → Secrets and variables → Actions → *New repository secret* con el nombre `AUTO_PR_TOKEN`.
   Sin este secret, los PR que abre el bot esperan a que alguien pulse «Approve and run».
   *(Configurado el 2026-12-11: los PR ya se abren, aprueban y unen solos.)*
