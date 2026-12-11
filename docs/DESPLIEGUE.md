# Despliegue del backend en Render (plan gratuito) sin tumbar el servicio

## Cómo funciona

```
PR con cambios en services/api
  └─ CI: lint, typecheck, tests con PostgreSQL y PRUEBA DEL CONTENEDOR
       (construye la imagen, la arranca, pide /health y la apaga con SIGTERM)
        └─ verde → se une solo a main
             └─ CI de main en verde
                  └─ «Desplegar API en Render»
                       1. migraciones en Supabase (si existe «npm run migrate»)
                       2. dispara el Deploy Hook de Render
                       3. Render construye el contenedor nuevo; el viejo sigue atendiendo
                       4. cuando /health del nuevo responde 200, Render le pasa el tráfico
                          y apaga el viejo con SIGTERM (Nest termina las peticiones en curso)
                       5. el workflow espera hasta ver el commit nuevo en /health
                       6. si falla: issue «despliegue»; la versión anterior sigue en línea
```

- Solo se despliega si el cambio toca `services/api/` o `packages/contracts/`. Un cambio de documentación no redespliega.
- Un despliegue a la vez. Si se unen varios PR seguidos, se despliega el más nuevo.
- Despliegue manual: Actions → **Desplegar API en Render** → *Run workflow*.
- Para que no se duerma (en el plan gratuito, Render apaga el servicio tras ~15 min sin tráfico), **Mantener despierta la API** hace un ping a `/health` cada 10 minutos.

## Reglas para el dev de backend

1. **`/health` no consulta la base de datos.** Si Supabase tarda, Render creería que el contenedor está caído y lo reiniciaría.
2. **Escucha en `process.env.PORT`** (Render usa 10000) **y en `0.0.0.0`**. Ya está así en `src/main.ts`.
3. **Las migraciones solo agregan.** Durante unos segundos conviven la versión vieja y la nueva. Agregar columnas o tablas sirve; borrar o renombrar se hace en dos PR: primero el código deja de usarla y después se borra.
4. Si agregas migraciones, crea el script `"migrate"` en `services/api/package.json`. El CI lo corre contra el PostgreSQL de prueba y el despliegue lo corre contra Supabase antes de desplegar.

## Configuración única (la hace Mario)

### 1. Conexión de Supabase

1. Supabase → tu proyecto → botón **Connect** (arriba).
2. Elegir **Session pooler** (no "Direct connection": esa solo funciona por IPv6, y Render y GitHub Actions usan IPv4).
3. Copiar la URI `postgresql://postgres.<proyecto>:[YOUR-PASSWORD]@aws-...pooler.supabase.com:5432/postgres` y reemplazar `[YOUR-PASSWORD]` por la contraseña de la base de datos.

### 2. Crear el servicio en Render

1. [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service** → conectar GitHub → elegir `AkaMario/plastesoro`.
2. Llenar:
   | Campo | Valor |
   | :--- | :--- |
   | Name | `plastesoro-api` |
   | Language | **Docker** |
   | Branch | `main` |
   | Region | **Virginia (US East)** (la más cercana a Colombia) |
   | Root Directory | `services/api` |
   | Dockerfile Path | `./Dockerfile` (relativo a Root Directory; si Render pide la ruta completa: `services/api/Dockerfile`) |
   | Instance Type | **Free** |
3. **Environment Variables**:
   - `DATABASE_URL` = la URI de Supabase del paso 1.
   - `NODE_ENV` = `production`.
4. **Advanced**:
   - **Health Check Path** = `/health`
   - **Auto-Deploy** = **Off** (despliega GitHub Actions, solo cuando el CI está en verde).
5. **Create Web Service**. El primer despliegue lo hace Render solo.
6. Cuando termine, abrir `https://plastesoro-api.onrender.com/health` (o la URL que muestre Render). Tiene que responder `{"status":"ok",...}`.

### 3. Conectar GitHub con Render

En GitHub → `AkaMario/plastesoro` → **Settings** → **Secrets and variables** → **Actions**:

| Pestaña | Nombre | Valor |
| :--- | :--- | :--- |
| Secrets → New repository secret | `RENDER_DEPLOY_HOOK_URL` | Render → servicio → **Settings** → **Deploy Hook** → copiar la URL |
| Secrets → New repository secret | `SUPABASE_DB_URL` | La misma URI de Supabase (solo hace falta cuando haya migraciones) |
| **Variables** → New repository variable | `API_URL` | La URL pública del servicio, sin `/` al final (ej. `https://plastesoro-api.onrender.com`) |

### 4. Probar

GitHub → **Actions** → **Desplegar API en Render** → **Run workflow**. Debe terminar con `✅ En línea: ... corre <commit>`.
