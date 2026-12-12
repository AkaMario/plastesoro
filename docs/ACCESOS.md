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

## ¿Ya existen? No, todavía no

Hay que crearlos una vez, y lo hace **quien tiene la base de datos**:

1. En `backend/services/api/.env`, poner:
   - `DATABASE_URL`: el **Session pooler** de Supabase (puerto 5432) con la contraseña de la base.
   - `SUPABASE_SERVICE_ROLE_KEY`: la llave `sb_secret_…`.
2. Ejecutar, en este orden:
   ```bash
   npm --prefix backend/services/api run migrate        # tablas nuevas (recibos, canje, bonos)
   npm --prefix backend/services/api run seed           # usuarios, puntos de canje y comercios
   npm --prefix backend/services/api run auth:usuarios  # crea las cuentas en Supabase Auth
   ```
3. Poner `AUTH_ENABLED=true` en ese mismo `.env` y reiniciar la API.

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

## Para el front de cada uno

Crear `frontend/.env.local` a partir de `frontend/.env.example` y llenar:
- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (la llave `sb_publishable_…`).
- `NODE_HMAC_MASTER_KEY` (la misma de la API).

Si el front no tiene esas llaves, la web abre en **modo demo** y se entra eligiendo un usuario de prueba, sin
contraseña.
