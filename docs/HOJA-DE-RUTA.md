# Hoja de ruta: todo lo que falta

Lista única de pendientes para llegar a la demo y después a producción. Se actualiza en cada PR
que cierre algo. El detalle técnico vive en [CONTEXTO.md](./CONTEXTO.md) y [FRONTEND.md](./FRONTEND.md).

Leyenda: ✅ hecho · 🟡 a medias · ⬜ pendiente · 👤 lo tiene que hacer una persona (no se puede
automatizar).

---

## 1. Cómo se entra (ya resuelto)

Una sola app de Next.js con **una puerta por rol**. Todas usan la misma API y el mismo lote.

| Puerta | Quién entra | Dispositivo | Estado |
| :--- | :--- | :--- | :--- |
| `/entrar` | Personal | — | ✅ Correo y contraseña de Supabase (si el front tiene `NEXT_PUBLIC_SUPABASE_*`); si no, selector demo |
| `/garita/[nodo]` | Quien recicla (sin cuenta) | Pantalla del kiosco | ✅ «Llevas $X», elige dinero o bono +20 %, imprime el recibo |
| `/canje` | Punto de canje (`REDEMPTION_CASHIER`) | Computador con lector de barras | ✅ Cobrar recibos, canjes de hoy, mapa |
| `/aliado` | Comercio aliado (`MERCHANT`) | Celular | ✅ Recibir bono, bonos recibidos, mapa |
| `/recibo/[código]` | Público | Web | ✅ Estado del recibo o bono y dónde cobrar |
| `/app` | Ciudadano con cuenta (`CITIZEN`) | Celular | ✅ Fuera de la navegación: la garita ya no muestra QR |
| `/driver` | Driver (`DRIVER`) | Celular | ✅ |
| `/p2` | Punto 2 (`VALIDATOR_P2`) | Computador o tablet | ✅ |
| `/b2b` | Empresa (`B2B_ADMIN`) y flota (`FLEET_OPERATOR`) | Computador | ✅ |
| `/admin` | Operación (`PLATFORM_ADMIN`, entra a todas) | Computador | ✅ |
| `/verificar/[código]` | Público | Web | ✅ |

Redirección:

- Sin sesión, cualquier zona manda a `/entrar?siguiente=<ruta>`; al entrar vuelve a esa ruta si el rol
  puede verla, y si no, a la zona del rol.
- Con sesión pero en la zona de otro rol, se muestra «Esta zona es para…» con «Ir a mi zona» y
  «Entrar con otro usuario».
- La intro (`/`) manda a `/entrar?rol=…`, que abre la puerta de ese rol.
- En cada zona hay un botón **Demo** para cambiar de rol sin salir (solo mientras el login está apagado;
  con login real desaparece).

---

## 2. Frontend: vistas que faltan

### `/b2b` · Empresa ✅

Hecho: resumen, canecas (mapa + tabla), detalle con bloques, bitácora, mantenimiento y activar/desactivar,
nueva caneca (clic en el mapa), inteligencia de ubicación (calor, zonas, reubicar), lotes y su
recorrido con «Despachar recolección», recolecciones (cancelar, despachar pendientes), flota, equipo,
facturación por mes, certificados Ley REP (emitir, copiar enlace, ver público), alertas y ajustes.
`FLEET_OPERATOR` ve el menú reducido (sin facturación, certificados ni ajustes).

Falta:

- ✅ Sellar un bloque a mano (`POST /lots/:id/lock`) y abrir disputa desde la empresa (`POST /lots/:id/dispute`).
- ✅ Mover o renombrar una caneca: `PATCH /nodes/:id` y botón «Mover o renombrar» en `/b2b/canecas/[id]` (recalcula la zona; bloqueado si hay una recolección pendiente).

### `/admin` · Operación ✅

- ✅ Estado del sistema (`GET /health`).
- ✅ Organizaciones, usuarios y roles.
- ✅ Confianza (trust) de un usuario: historial y recálculo.
- ✅ Cola de KYC: ver documento (URL firmada), aprobar o rechazar.
- ✅ Retiros: reintentar y completar en sandbox.
- ✅ Zonas con polígono y multiplicador.
- ✅ Facturación mensual (`POST /billing/run-monthly`) y bitácora de administración.

### Público

- ✅ `/verificar/[código]`: verificación de un certificado Ley REP (sello válido/alterado, kg por material y zona, hash, imprimible).

### Pulido de lo que ya está

- ✅ Celebración al ganar una insignia de racha (capa sobre la sesión de depósito).
- ✅ Pantallas 404 y «sin acceso» con la marca.
- ⬜ Fotos de evidencia en la auditoría del Punto 2 y foto del documento en el KYC (esperan Storage y login).
- ⬜ Nombres de los recicladores en la auditoría (hoy se ve `···abc123`; falta un endpoint o un join).
- 🟡 Probar **todo** contra la API real con el seed (hasta ahora se verificó con una API simulada).

---

## 3. Backend: huecos que el frontend necesita

Rama `seguridad/…` para lo que toque permisos o esquema (merge manual).

1. ⬜ **El reciclador no puede seguir su lote con el login encendido.** `GET /lots/:id` no admite
   `CITIZEN`. Opción: agregar el estado del lote a `GET /deposits` o permitir `CITIZEN` en sus lotes.
2. ⬜ **No hay endpoint de subida de archivos.** KYC y auditoría suben directo a Supabase Storage;
   falta definir el bucket de fotos de auditoría y su política.
3. ⬜ **Nombres en la auditoría:** `GET /lots/:id` trae `user_id` sin nombre.
4. ⬜ **Firmar las llamadas de la garita en el servidor de Next** cuando `AUTH_ENABLED=true` y
   `REQUIRE_SIGNED_DEPOSITS=true` (la llave HMAC de la caneca nunca va al navegador).
5. ⬜ Bono de rachas en dinero (`bonus_cop`), pasando por el ledger con un movimiento nuevo.
6. ⬜ Tiempo real (SSE/WebSocket) y push; hoy todo es consulta periódica.
7. ⬜ Rutas multi-parada optimizadas (`route_plans` con OSRM / OR-Tools).
8. ⬜ Certificado REP complementario o correctivo (hoy es inmutable).
9. ⬜ **`GET /nodes` no trae los bloques.** La consola de empresa pide `GET /nodes/:id` por cada
   caneca para pintar el llenado (N+1). Conviene un `?include=blocks` o un endpoint de resumen.
10. ⬜ **Órdenes sin nombres:** `GET /pickup-orders` trae `driver_user_id` y `node_ids`; la consola
    cruza con `GET /users` y `GET /nodes`. Un join con nombre y código ahorraría pedidos.

---

## 4. Lo que tiene que hacer una persona 👤

### Para probar con datos reales (local)

1. 👤 Poner la contraseña de la base en `backend/services/api/.env` (`DATABASE_URL`). No pegarla en chats.
2. Correr `migrate` y `seed` contra una base **local** (`DATABASE_URL` explícita; ver AGENTS.md).
3. Arrancar la API (puerto 3000) y el front (`npm --prefix frontend run dev`), y entrar por `/entrar`.
4. 👤 Aplicar la migración `0004_recibos_canje_bonos.sql` y el seed en Supabase (`npm run migrate` y
   `npm run seed` con el Session pooler).
5. 👤 Poner `SUPABASE_SERVICE_ROLE_KEY` en `backend/services/api/.env` y correr
   `npm --prefix backend/services/api run auth:usuarios`: crea las cuentas del personal y deja las
   contraseñas en `backend/services/api/usuarios-demo.local.txt` (no se sube a git).
6. 👤 Crear `frontend/.env.local` desde `frontend/.env.example` (anon key de Supabase y la misma
   `NODE_HMAC_MASTER_KEY` de la API).

### Supabase

1. 👤 Crear el bucket privado `kyc` y su política de Storage.
2. 👤 Definir el bucket de fotos de auditoría.
3. 👤 Activar los proveedores de login y registrar las URLs de Vercel.
4. ✅ Login con correo y contraseña en `/entrar` (GoTrue REST) y script de cuentas del personal.
5. 👤 Vincular el primer `PLATFORM_ADMIN` y luego `AUTH_ENABLED=true` en Render.

### Despliegue

1. 👤 Render con el Blueprint `render.yaml`: secretos nuevos (no los de desarrollo), `DATABASE_URL`
   del **Session pooler (5432)**, `REQUIRE_SIGNED_DEPOSITS=true`.
2. 👤 Vercel para el front con `NEXT_PUBLIC_API_URL` apuntando a la API de Render.
3. Redis con `maxmemory-policy noeviction` para la cola.
4. **No** publicar la API con `AUTH_ENABLED=false` y datos reales.

### Pagos e IoT

1. 👤 Wompi Pagos a Terceros: activación por el representante legal; confirmar Nequi y Daviplata.
   Solo sandbox. `PAYOUTS_LIVE_ENABLED` se queda en `false`.
2. 👤 Broker MQTT administrado (EMQX o HiveMQ) con TLS 8883, certificado y llave HMAC por caneca.

---

## 5. Antes de la demo

- ⬜ Ensayo completo con la API real: depositar en `/garita/<nodo>` (simulador) → elegir dinero o bono
  → la garita imprime el recibo → la cajera lo cobra en `/canje` → si fue bono, el comercio lo recibe
  en `/aliado` → el bloque se llena → Carlos recoge con precinto → Punto 2 aprueba.
- ✅ Recorrido de recibo, canje y bono probado contra la API simulada (kiosco, `/canje`, `/aliado`,
  `/recibo`).
- ⬜ Revisar que las cifras de la intro coincidan con el modelo de negocio v2.2 (sección «Quién gana»).
- ⬜ Tener a mano el botón **Demo** de cada zona para saltar de rol durante la presentación.

---

## 6. Calidad

- ✅ `tsc`, `eslint` y `next build` pasan en el front.
- ⬜ Pruebas end-to-end del recorrido del lote (Playwright) contra el seed.
- ⬜ Revisión de accesibilidad (teclado, contraste, lectores de pantalla) en las consolas.
- ⬜ Revisión de rendimiento en celulares de gama baja (mapa y cámara).
