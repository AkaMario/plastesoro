# Frontend de Plastesoro

App Next.js (App Router) con TypeScript y React. Por ahora tiene la **intro**: un recorrido guiado por el scroll con la caneca en 3D (el modelo de Blender), que termina llevando a cada usuario a su zona.

## Correrlo

```bash
cd frontend
npm install
npm run dev        # http://localhost:3001 (el 3000 queda para la API)
```

Otros comandos: `npm run build`, `npm run lint`, `npm run typecheck`.

## Rutas

| Ruta | Qué es |
| :--- | :--- |
| `/` | Intro: 00 Inicio · 01 El problema · 02 La caneca · 03 El recorrido · 04 Quién gana · 05 Entra |
| `/app` | Zona del reciclador |
| `/b2b` | Consola de empresa |
| `/driver` | App del driver |
| `/p2` | Consola del Punto 2 |
| `/verificar/[código]` | Verificación pública de un certificado Ley REP |

La guía de qué llama cada pantalla a la API está en [`docs/FRONTEND.md`](../docs/FRONTEND.md).

## Cómo está hecha la intro

```
src/components/intro/
  Intro.tsx            página: precarga, capítulos, scroll suave (Lenis), índice, lecturas, ficha de partes y salida
  Escena.tsx           lienzo 3D: luces, resolución adaptativa y pausa cuando no se ve
  escena/Caneca.tsx    modelo, cámara por capítulo, animación de Blender con el scroll, rayos X y marcadores
  escena/Flujo.tsx     tubos de luz con el camino de la botella (depósito y recogida)
  escena/Mar.tsx       mar Caribe en shader (GPU) e isla de arena
  escena/Botellas.tsx  botellas flotando (instanciadas)
  escena/olas.ts       fórmula de las olas, compartida por el shader y las botellas
  escena/poses.ts      encuadres de cámara por capítulo y tramos del recorrido
  datos.ts             todos los textos, pasos, partes (con su ficha) y cifras
  estado.ts            estado compartido entre el DOM y la escena (se muta sin re-renderizar)
  intro.module.css     estilos
src/components/marca/Logo.tsx   logo en SVG (la "P" de flecha + "lastesoro")
public/modelos/caneca.glb       modelo de Blender con AO horneada, Draco y sus animaciones
public/draco/                   decodificador Draco (local, sin CDN)
```

- **El scroll controla todo.** `Intro.tsx` calcula en qué capítulo vas (`estado.cap`, un número continuo) y cuánto avanzaste dentro de "La caneca" y "El recorrido". La escena lee ese estado en cada frame y mueve cámara y caneca con amortiguación. React solo se re-renderiza cuando cambia el capítulo, la parte o el paso.
- **La animación de Blender va con el scroll, no con el reloj.** En "El recorrido" el avance se traduce a fotogramas del GLB (botella que entra, tambor, clasificador, puerta y cajón), y el flujo de luz dibuja el camino al mismo ritmo.
- **Rayos X.** En los lockers y en el recorrido la carcasa se vuelve vidrio con sus contornos, para ver el interior.
- **Rendimiento.** Mar en la GPU, botellas instanciadas, sombra y oclusión horneadas (sin sombras en tiempo real), sin `backdrop-filter`, resolución que baja sola si el equipo no alcanza, y la escena deja de dibujar en el cierre.
- **Cifras.** Lo de dinero en "Quién gana" y la ficha técnica de las partes son supuestos o valores de diseño, marcados como tal en la página.

Para cambiar textos basta con editar `datos.ts`; para los encuadres, `escena/poses.ts`.

### Regenerar el modelo

El GLB sale de `blender/plastesoro_caneca.blend` con el script de horneado (AO de 2048 px para carcasa e interior, Draco, texturas JPEG):

```bash
blender -b blender/plastesoro_caneca.blend -P blender/bake_web.py -- frontend/public/modelos/caneca.glb
```

La pantalla con «Llevas», los botones Dinero/Bono y la impresora con el recibo se agregan al `.blend`
con `blender -b blender/plastesoro_caneca.blend -P blender/actualizar_pantalla_recibo.py` (idempotente).

## Zonas por rol

Una sola app de Next.js con una zona por rol. Todas hablan con la misma API (`NEXT_PUBLIC_API_URL`,
por defecto `http://localhost:3000`); el lote es el hilo que conecta lo que hace cada rol.

| Ruta | Rol | Estado |
| :--- | :--- | :--- |
| `/entrar` | Personal | Con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`: correo y contraseña (el perfil sale de `GET /auth/me`). Sin ellas: una puerta por rol con usuarios del seed (modo demo, `AUTH_ENABLED=false`). `?siguiente=` vuelve a la ruta pedida; `?rol=` abre la puerta de ese rol |
| `/app` | CITIZEN | Fuera de la navegación (la garita ya no usa QR). Hecho: inicio, escanear + sesión en vivo, billetera, retiros, medios, depósitos, seguimiento del lote, racha, mapa, KYC, notificaciones, perfil |
| `/garita`, `/garita/[nodo]` | SYSTEM_NODE (kiosco) | Hecho: «Llevas $X», elegir dinero o bono +20 %, recibo impreso con código de barras (impresión a los 90 s si nadie elige), bloques, bitácora y simulador de hardware. Habla con la API por `/api/garita`, que firma con HMAC en el servidor (`NODE_HMAC_MASTER_KEY`) |
| `/canje` | REDEMPTION_CASHIER | Hecho: cobrar recibos (lector USB, cámara con BarcodeDetector o a mano), total en efectivo y bono, bono impreso, canjes de hoy y mapa de puntos y aliados |
| `/aliado` | MERCHANT | Hecho: recibir bono, bonos recibidos, mapa |
| `/recibo`, `/recibo/[código]` | Público | Hecho: consulta de recibo o bono y mapa de dónde cobrar |
| `/driver` | DRIVER, FLEET_OPERATOR | Hecho: turno (disponibilidad), órdenes disponibles/mías/historial, ruta con mapa, llave de la puerta trasera, recolección por precinto, entrega en el Punto 2, ganancias, retiros, KYC y perfil. Reporta el GPS cada 30 s |
| `/p2` | VALIDATOR_P2 | Hecho: bandeja con indicadores, lotes por estado, auditoría (aprobar con peso y pureza o rechazar marcando infractores), liquidar, alertas e integridad del ledger |
| `/b2b` | B2B_ADMIN, FLEET_OPERATOR | Hecho: resumen, canecas en mapa y detalle (bloques, bitácora, mantenimiento, activar), nueva caneca, inteligencia de ubicación, lotes con despacho, recolecciones, flota, equipo, facturación, certificados Ley REP, alertas y ajustes. El operador de flota ve un menú reducido |
| `/verificar/[código]` | Público | Hecho: sello válido/alterado, kg por material y zona, hash y cabeza del ledger; imprimible |
| `/admin` | PLATFORM_ADMIN | Pendiente (ver `docs/HOJA-DE-RUTA.md`) |

```text
src/lib/api.ts            cliente HTTP: Idempotency-Key en todo POST y errores en español
src/lib/consulta.ts       useConsulta(): caché + refresco periódico (la API no tiene tiempo real)
src/lib/sesion.tsx        sesión demo (id en localStorage); con login, aquí entra Supabase
src/lib/demo.ts           usuarios del seed y zona de cada rol
src/components/ui         kit compartido: botones, tarjetas, insignias, listas, hojas, avisos
src/components/shell      Guardia por rol, ShellMovil (reciclador/driver), ShellConsola (P2/empresa/admin)
src/components/billetera  billetera, retirar y medios: los reutiliza el driver con otra `base`
src/components/cuenta     verificación (KYC), notificaciones y perfil
src/components/mapa       MapLibre + OpenStreetMap
```

- **Guardia.** Sin sesión manda a `/entrar?siguiente=<ruta>`; con un rol que no es de la zona muestra «Esta zona es para…» con «Ir a mi zona» y «Entrar con otro usuario». PLATFORM_ADMIN entra a todas. El botón **Demo** de las barras cambia de rol sin salir.
- **Navegación instantánea.** Las zonas no pintan nada hasta saber quién entra, por eso `next.config.ts` usa
  `instantInsights.validationLevel: "manual-warning"`.
- **Garita y simulador.** El QR lleva un enlace a `/app/escanear?t=<token>`: con la cámara del celular abre la app y
  reclama la sesión solo. Los depósitos del simulador van sin `userId`, y la API los asigna a la sesión abierta.
  Funciona porque hoy `AUTH_ENABLED=false` y `REQUIRE_SIGNED_DEPOSITS=false`; con el login encendido esas llamadas
  deben firmarse con HMAC desde el servidor de Next, nunca desde el navegador.
- **Driver en la demo.** La API exige estar a menos de 100 m de la garita para pedir la llave y recoger. El interruptor
  «Demo: estoy en la parada» manda la posición de la garita en vez del GPS real; «Demo: la garita lee la llave» llama a
  `POST /nodes/:id/rear-door/verify` como lo haría la cerradura.
- **Huecos del backend que afectan al front:** con el login encendido, CITIZEN no puede leer `GET /lots/:id`
  (el seguimiento del lote funciona hoy porque todo está abierto); la foto del KYC espera el bucket `kyc` y el login.


## Recorrido visual (`/recorrido`)

Cuenta el proceso completo en tres historias (quien recicla, logística y empresa, dinero) con la garita y el
punto de canje en 3D. Para regenerar el modelo del punto de canje desde el GLB original:

```bash
blender -b -P blender/preparar_punto_canje.py -- ruta/a/recycling_kiosk.glb
```
