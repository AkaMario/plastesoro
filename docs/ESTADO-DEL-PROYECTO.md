# Estado del proyecto Plastesoro (léelo primero)

Una sola página para saber **qué hay, cómo se conecta, qué falta y qué hacer para la demo**.
El detalle técnico está en [CONTEXTO.md](./CONTEXTO.md) y la lista fina de pendientes en
[HOJA-DE-RUTA.md](./HOJA-DE-RUTA.md).

Leyenda: ✅ hecho · 🟡 hecho pero sin probar con la base real · ⬜ falta · 👤 lo hace una persona

---

## 1. La idea en 30 segundos

1. La persona mete botellas en la **garita** (caneca inteligente). No necesita celular ni cuenta.
2. La pantalla le muestra **cuánto lleva** y le pregunta: **¿dinero o bono?** (el bono vale 20 % más).
3. La garita **imprime un recibo** con un código `R-XXXX-XXXX` (vale 20 días).
4. Va a un **punto de canje**: le pagan en efectivo o le dan un **bono** para restaurantes y tiendas aliadas.
5. Cuando un bloque de la garita se llena, un **driver** lo recoge sellado y lo lleva al **Punto 2**,
   donde se pesa y audita. La **empresa** que paga la garita recibe su certificado **Ley REP**.

## 2. Quién entra y a dónde

| Quién | Dónde | Dispositivo | Estado |
| :--- | :--- | :--- | :--- |
| Quien recicla (sin cuenta) | `/garita/[nodo]` | Pantalla de la caneca | ✅ |
| Cajero del punto de canje | `/canje` | Computador + lector de barras | ✅ |
| Restaurante o tienda aliada | `/aliado` | Celular | ✅ |
| Driver | `/driver` | Celular | ✅ |
| Operario del Punto 2 | `/p2` | Computador | ✅ |
| Empresa (y su operador de flota) | `/b2b` | Computador | ✅ |
| Operación Plastesoro | `/admin` | Computador | ✅ |
| Público | `/`, `/recorrido`, `/recibo/[código]`, `/verificar/[código]` | Web | ✅ |

**Login**: `/entrar` muestra las puertas por rol; cada una lleva a la vista de inicio de sesión `/entrar/sesion`, donde se entra con correo y contraseña de Supabase.
Si el front no tiene las llaves de Supabase, entra en **modo demo** (elegir un usuario de prueba).

## 3. Cómo está armado

```
frontend/ (Next.js, Vercel)  ──HTTP──▶  backend/services/api (NestJS, Render)  ──▶  Supabase (Postgres + Auth)
   │  /api/garita firma como la caneca (HMAC)        │ ledger de doble entrada, lotes, recibos
   └─ login: Supabase Auth (correo y contraseña)     └ verifica el token de Supabase (JWKS)
```

- Las tablas **no** se exponen por Supabase: el front solo habla con la API.
- El dinero es **simulado** (no hay pagos reales).

## 4. Qué está hecho

| Parte | Estado |
| :--- | :--- |
| Recorrido visual `/recorrido`: tres historias con la garita y el punto de canje en 3D | ✅ |
| Intro 3D con el modelo de la caneca (pantalla «Llevas», botones Dinero/Bono, impresora con recibo) | ✅ |
| Garita: suma lo que llevas, elegir dinero o bono, recibo impreso con código de barras, simulador de hardware | ✅ |
| Canje: escanear varios recibos, total, efectivo, bono impreso, canjes del día, mapa de puntos y aliados | ✅ |
| Comercio aliado: validar y recibir el bono, historial | ✅ |
| Driver, Punto 2, Empresa (14 pantallas), verificación pública de certificados | ✅ |
| API: recibos, canje, bonos, vencimiento a 20 días, todo en el ledger | 🟡 compila; las pruebas corren en CI |
| Migración `0004_recibos_canje_bonos.sql` y seed (6 puntos de canje, 5 aliados, cajera y comercio) | 🟡 escrita, **no aplicada** en Supabase |
| Login real en el front + script que crea las cuentas del equipo | 🟡 listo, falta conectar (ver sección 5) |

## 5. Para que funcione con la base real (hoy) 👤

En este orden:

1. 👤 Poner la **contraseña de la base** en `backend/services/api/.env` (reemplazar `[TU-PASSWORD]`,
   tres veces). No pegarla en chats.
2. Aplicar la migración y el seed (Session pooler, puerto 5432):
   ```bash
   npm --prefix backend/services/api run migrate
   npm --prefix backend/services/api run seed
   ```
3. Crear las cuentas del equipo (la llave secreta ya está en el `.env` del backend):
   ```bash
   npm --prefix backend/services/api run auth:usuarios
   ```
   Las contraseñas quedan en `backend/services/api/usuarios-demo.local.txt` (no se sube a git).
4. En `backend/services/api/.env` poner `AUTH_ENABLED=true` y arrancar la API (`npm --prefix backend/services/api run dev`).
5. El front ya tiene `frontend/.env.local` con la llave publicable. Arrancarlo
   (`npm --prefix frontend run dev`) y entrar por `/entrar` con una de esas cuentas.

Cuentas que se crean (correo → zona): `canje@demo.plastesoro.co` → `/canje`,
`aliado@demo.plastesoro.co` → `/aliado`, y las del driver, Punto 2, empresa y operación del seed.

## 6. Qué falta

**Para la demo (mañana):**
- ⬜ Pasos de la sección 5 (base, cuentas, `AUTH_ENABLED=true`).
- ⬜ Ensayo completo: depositar → recibo → cobrar en `/canje` → usar el bono en `/aliado` →
  driver recoge → Punto 2 aprueba.
- ⬜ Subir el código: ramas y PR (el backend en una rama `seguridad/…`, por tocar ledger y esquema).

**Después de la demo:**
- ⬜ Desplegar API en Render y front en Vercel con secretos nuevos.
- ⬜ Liquidar a los comercios aliados lo que se les debe por bonos, y fondo de caja por punto de canje.
- ⬜ Impresora y caneca físicas (MQTT con TLS, llave por caneca), pagos reales con Wompi.
- ⬜ Pruebas end-to-end y revisión de accesibilidad.

## 7. Seguridad: importante

- La **llave secreta** de Supabase (`sb_secret_…`) solo va en el `.env` del backend. Nunca en el
  front, en git ni en chats. Como se compartió por chat, conviene **rotarla** en Supabase
  (Settings → API Keys) cuando pase la demo.
- La llave **publicable** (`sb_publishable_…`) sí puede ir en el front.
