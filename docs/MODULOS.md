# Cómo crear cada módulo del monorepo

Cada módulo es una carpeta con su propio `package.json`. Apenas exista ese archivo, el CI lo detecta solo y corre en él `lint`, `typecheck`, `test` y `build` (solo los scripts que existan). En un Pull Request solo se valida el módulo que tocaste.

Las carpetas `apps/web-b2b`, `apps/mobile-ops` y `services/api` **no existen todavía a propósito**: los generadores (`create-next-app`, `nest new`, `create-expo-app`) fallan si la carpeta ya tiene archivos.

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
| `apps/web-b2b` | Frontend Web B2B | `cd apps && npx create-next-app@latest web-b2b --ts --tailwind --eslint --app --use-npm` |
| `apps/mobile-ops` | Móvil / PWA | `cd apps && npx create-expo-app@latest mobile-ops` *(o otro `create-next-app` si se decide PWA)* |
| `services/api` | Backend y datos | `cd services && npx @nestjs/cli new api --package-manager npm --skip-git` |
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

## services/api y la base de datos

En CI, `services/api` corre con un PostgreSQL 16 + PostGIS de prueba y recibe la variable:

```
DATABASE_URL=postgresql://plastesoro:plastesoro@localhost:5432/plastesoro_test
```

Si el módulo tiene un script `migrate` en su `package.json`, el CI lo corre antes de los tests. Las migraciones tocan una zona delicada, así que un PR que las cambie espera un «Merge» manual.
