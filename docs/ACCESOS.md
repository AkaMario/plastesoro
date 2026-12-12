# Accesos: cómo funciona el login y con qué usuario entra cada uno

## Cómo funciona

1. En la web se entra por **`/entrar`**, se elige la puerta del rol y luego, en **`/entrar/sesion`**, se escriben
   el correo y la contraseña.
2. El correo y la contraseña los valida **Supabase Auth**. La API recibe el token, busca al usuario en la tabla
   `users` (por `auth_user_id`) y saca su **rol**. Con ese rol, la web lo manda a su zona y la API solo le deja
   ver lo suyo.
3. **Quien recicla no tiene usuario:** deposita en la garita y recibe un recibo impreso.

## Usuarios (vienen del seed)

| Rol | Correo | Entra a |
| :--- | :--- | :--- |
| Driver | `carlos@demo.plastesoro.co` | `/driver` |
| Punto 2 | `punto2@demo.plastesoro.co` | `/p2` |
| Empresa | `admin@demo.plastesoro.co` | `/b2b` |
| Operación (entra a todas las zonas) | `ops@demo.plastesoro.co` | `/admin` |
| Punto de canje | `canje@demo.plastesoro.co` | `/canje` |
| Comercio aliado | `aliado@demo.plastesoro.co` | `/aliado` |

## Estado de la puesta en marcha

La migración `0004` y el seed ya se ejecutaron en Supabase. Los perfiles de la tabla `users` ya existen. En esta puesta en marcha queda pendiente crear y vincular sus cuentas de Supabase Auth y después activar `AUTH_ENABLED=true`.

1. En [el panel de Supabase del proyecto](https://supabase.com/dashboard/project/rhedtnyqcxxiuykiwvvo), **Connect → Session pooler** muestra la URL de conexión por el puerto `5432`. `DATABASE_URL` ya está configurada en el `.env` local de la API.
2. En [Settings → API Keys](https://supabase.com/dashboard/project/rhedtnyqcxxiuykiwvvo/settings/api-keys), copia una llave de **Secret keys** (`sb_secret_…`) a `SUPABASE_SERVICE_ROLE_KEY` en `backend/services/api/.env`. El script la usa para administrar las cuentas en Supabase Auth.
3. Ejecuta desde la raíz:
   ```bash
   npm --prefix backend/services/api run auth:usuarios
   ```
4. Pon `AUTH_ENABLED=true` en ese mismo `.env` y reinicia la API.

## Contraseñas

- Las crea al azar `auth:usuarios` y quedan **solo** en el computador de quien lo ejecutó, en
  `backend/services/api/usuarios-demo.local.txt`. Ese archivo no se sube a git y el script no las imprime en
  consola.
- **No se escriben en este documento ni en el repo.** Quien ejecutó el script le pasa a cada persona su
  contraseña por mensaje privado.
- Para cambiar la contraseña de alguien:
  ```bash
  npm --prefix backend/services/api run auth:usuarios -- --reset canje@demo.plastesoro.co
  ```

## Llave pública del frontend

El navegador envía `NEXT_PUBLIC_SUPABASE_ANON_KEY` en el encabezado `apikey` al iniciar sesión o renovar la sesión en Supabase Auth. La llave identifica a la aplicación. El correo y la contraseña identifican a la persona, y la API de Plastesoro valida su token y consulta su rol.

1. En [Settings → API Keys](https://supabase.com/dashboard/project/rhedtnyqcxxiuykiwvvo/settings/api-keys), copia **Publishable key** (`sb_publishable_…`).
2. Guárdala como `NEXT_PUBLIC_SUPABASE_ANON_KEY` en `frontend/.env.local` y reinicia el frontend. El nombre de la variable conserva `ANON_KEY` por compatibilidad con el código actual y acepta la llave pública moderna.

En esta copia local ya se configuraron `NEXT_PUBLIC_SUPABASE_URL` y `NODE_HMAC_MASTER_KEY`. Para preparar otra copia, usa `frontend/.env.example` y asigna al `NODE_HMAC_MASTER_KEY` local el mismo valor que usa la API.

Si el front no tiene esas llaves, la web abre en **modo demo** y se entra eligiendo un usuario de prueba, sin
contraseña.
