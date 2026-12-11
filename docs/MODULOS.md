# Cómo crear cada módulo del monorepo

Cada módulo es una carpeta con su propio `package.json`. Apenas exista ese archivo, el CI lo detecta solo y corre en él `lint`, `typecheck`, `test` y `build` (solo los scripts que existan). En un Pull Request solo se valida el módulo que tocaste.

Las carpetas `apps/web-b2b` y `apps/mobile-ops` **no existen todavía a propósito**: los generadores (`create-next-app`, `nest new`, `create-expo-app`) fallan si la carpeta ya tiene archivos.

## Pasos para cada dev

> **Mario / rama `develop`:** antes de subir, actualízala con `main`: `git checkout develop && git pull origin main && git push origin develop`. Cada push a `develop` abre o actualiza el PR **develop → main**, que se une solo si pasa las pruebas.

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
| `apps/web-b2b` | Frontend Web B2B | `cd apps && npx create-next-app@latest web-b2b --ts --tailwind --eslint --app --use-npm` |
| `apps/mobile-ops` | Móvil / PWA | `cd apps && npx create-expo-app@latest mobile-ops` *(o otro `create-next-app` si se decide PWA)* |
| `services/api` | Backend y datos (Mario) | Se sube por la rama **`develop`** (ver abajo). |
| `simulator/edge-bin-sim` | IoT y Simulador | `mkdir -p simulator/edge-bin-sim && cd simulator/edge-bin-sim && npm init -y` |

Si algún generador crea una carpeta `.git` dentro del módulo, bórrala: el repositorio es uno solo.

## Usar los contratos compartidos

`packages/contracts` tiene los estados del lote (FSM), los movimientos del ledger, los roles y los eventos de la garita. Para usarlo desde un módulo:

```bash
npm install ../../packages/contracts      # desde apps/<x>, services/<x> o simulator/<x>
```

```ts
import { transitionLot, shouldDispatchPickup, type DepositEvent } from '@plastesoro/contracts';
```

Antes de usarlo en local, compílalo una vez: `npm --prefix packages/contracts install && npm --prefix packages/contracts run build`. El CI lo compila solo.

Si cambias `packages/contracts`, el CI valida **todos** los módulos, porque todos dependen de él.

## services/api y Supabase

El backend (lo sube Mario por la rama `develop`) usa **Supabase** con `@supabase/supabase-js`.

- **El CI nunca se conecta a Supabase.** Le pasa valores falsos (`SUPABASE_URL=http://127.0.0.1:54321`, `SUPABASE_KEY`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` = `ci-sin-supabase`) para que `createClient()` no falle al iniciar. Cualquier llamada real falla enseguida.
- Por eso las **pruebas no deben llamar a Supabase de verdad**: simula (mock) el cliente o prueba la lógica sin la base.
- Las credenciales reales van solo en el `.env` local (nunca en el repo) y en el servidor donde se despliegue.
- Si un cambio es delicado (pagos, esquema de datos), usa una rama `seguridad/...`: queda marcado como **Alto riesgo** y espera un «Merge» manual.

## Configuración única del repo (la hace Mario, dueño del repo)

Para que todo sea autónomo, sin pulsar «Approve and run», «Approve» ni «Merge»:

1. **Colaboradores:** Settings → Collaborators → agregar a los 5 con permiso *Write*. Todos suben ramas al repo, no a forks.
2. **Permitir que Actions apruebe PRs:** Settings → Actions → General → *Workflow permissions* → marcar **Allow GitHub Actions to create and approve pull requests**. *(Ya está activo: el PR #2 lo abrió el bot.)*
3. **Secret `AUTO_PR_TOKEN`:** crear un *fine-grained token* en GitHub → Settings → Developer settings → Personal access tokens, solo para `AkaMario/plastesoro`, con permisos **Contents: Read and write**, **Pull requests: Read and write** y **Workflows: Read and write**. Guardarlo en el repo en Settings → Secrets and variables → Actions → *New repository secret* con el nombre `AUTO_PR_TOKEN`.
   Sin este secret, los PR que abre el bot esperan a que alguien pulse «Approve and run».
   *(Configurado el 2026-12-11: los PR ya se abren, aprueban y unen solos.)*
