# Evaluación del proyecto frente a lo establecido

Fecha: 2026-12-11 (víspera de la demo). Compara lo que piden [ARQUITECTURA.md](./ARQUITECTURA.md),
[PROPUESTA-NEGOCIO.md](./PROPUESTA-NEGOCIO.md), [DECISIONES.md](./DECISIONES.md) y las decisiones
del equipo del 11-dic (recibo impreso, canje, bonos) con lo que hay hoy en el código.

Leyenda: ✅ hecho · 🟡 parcial o sin probar con la base real · ⬜ falta · ↪ cambió por decisión del equipo

---

## 1. Resumen

| Bloque | Estado | Comentario |
| :--- | :---: | :--- |
| Garita (pantalla, simulador de hardware, recibo impreso) | ✅ | Kiosco web + simulador; hardware real no existe (esperado en hackathon). |
| Recibo, canje y bonos (modelo nuevo) | 🟡 | Front y API completos; migración 0004 **sin aplicar** en Supabase. |
| Lotes con FSM y ledger de doble entrada | ✅ | Probado en CI; verificación de integridad del ledger. |
| Logística (órdenes, driver, puerta trasera, precinto) | ✅ | Batching simple; sin optimización de rutas real. |
| Punto 2 (pesaje, auditoría, aprobación, liquidación) | ✅ | Falta foto de evidencia (Storage). |
| Consola empresa B2B y certificado Ley REP | ✅ | 14 pantallas; verificación pública del certificado. |
| Login real con roles | 🟡 | Vista de inicio de sesión lista; faltan cuentas en Supabase y `AUTH_ENABLED=true`. |
| Operación `/admin` | ✅ | Identidad, retiros, zonas, facturación y bitácora. |
| **Ver el proceso completo de forma visual (simulación)** | ✅ | `/recorrido`: tres historias paso a paso con la garita y el punto de canje en 3D. Ver §5. |
| Despliegue (Render + Vercel) | ⬜ | Documentado, no hecho. |

## 2. Lo establecido, punto por punto

### 2.1 Garita (ARQUITECTURA §3)

| Establecido | Estado |
| :--- | :---: |
| Pantalla de interacción frontal | ✅ «Llevas $…», dinero o bono |
| QR dinámico para vincular al usuario | ↪ Reemplazado por **recibo impreso** (nadie escanea QR en la playa) |
| Filtro: rechazo de no aptos, compuerta 3–5 s | ✅ simulado (botón «Rechazar») |
| Clasificación PET / HDPE / PP | ✅ simulada; sin TinyML real |
| Bloques con sensor de llenado y sellado al 80 % | ✅ (umbral 85 % en el simulador) |
| Puerta trasera con verificación del driver | ✅ token + orden asignada; ⬜ geocerca real |
| Cola offline-first con eventos firmados | 🟡 firma HMAC e idempotencia ✅; cola local ⬜ (no hay hardware) |
| MQTT / LTE-M | ⬜ (HTTP firmado por ahora) |
| Modelo 3D de la garita | ✅ con pantalla nueva e impresora |

### 2.2 Persona que recicla (PROPUESTA §3 y decisiones del 11-dic)

| Establecido | Estado |
| :--- | :---: |
| Depositar sin cuenta ni celular | ✅ |
| Elegir efectivo o bono (+20 %) | ✅ |
| Recibo con vigencia de 20 días | ✅ |
| Cobrar en punto de canje, juntando varios recibos | ✅ `/canje` |
| Consultar el recibo y ver dónde cobrar | ✅ `/recibo/[código]` |
| Reciclador con cuenta (`/app`, rachas, billetera) | 🟡 existe, fuera de la navegación principal |
| Seis fuentes de ingreso del reciclador | 🟡 kilo ✅, bono mar ✅ (API), driver ✅; guardián, hoteles y Decreto 596 ⬜ (no son software de la demo) |

### 2.3 Logística híbrida (ARQUITECTURA §4)

| Establecido | Estado |
| :--- | :---: |
| Flota propia de la empresa | ✅ `/b2b/flota` |
| Red abierta de drivers | ✅ `/driver` (tomar órdenes) |
| Batching geoespacial | 🟡 agrupación simple con PostGIS; ⬜ OR-Tools / OSRM |
| Precinto único y estado `IN_TRANSIT` | ✅ |

### 2.4 Lote, ledger y pagos (ARQUITECTURA §5)

| Establecido | Estado |
| :--- | :---: |
| FSM del lote con eventos inmutables | ✅ |
| Ledger de doble entrada append-only, verificable | ✅ |
| Split payment al aprobar (usuario, driver, plataforma) | ✅ |
| Pago inmediato del recibo; el fondo absorbe rechazos | ✅ (cuenta `RECIBOS_POR_PAGAR`) |
| Retiros a Nequi / Wompi | 🟡 sandbox simulado; pagos reales apagados a propósito |
| Liquidar a los comercios el valor de los bonos | ⬜ |
| Fondo de caja por punto de canje | ⬜ |

### 2.5 Empresa y Ley REP

| Establecido | Estado |
| :--- | :---: |
| Elegir zonas y activar canecas | ✅ |
| Certificado Ley REP verificable | ✅ |
| Inteligencia de zonas / reubicación | ✅ `/b2b/inteligencia` |
| Facturación mensual | ✅ consulta; ⬜ corrida desde `/admin` |

### 2.6 Plataforma

| Establecido | Estado |
| :--- | :---: |
| RBAC por rol en API | ✅ |
| Login real (Supabase) con vista propia | 🟡 falta crear cuentas y encender |
| Tiempo real (SSE / WebSocket) | ⬜ consulta periódica |
| Subida de archivos (KYC, evidencia) | ⬜ |
| Operación `/admin` (KYC, retiros, zonas, bitácora) | ✅ |
| Pruebas end-to-end y accesibilidad | ⬜ |

## 3. Guion de demo de 3 minutos (ARQUITECTURA §7.2) vs. hoy

| Paso | ¿Se puede mostrar hoy? |
| :--- | :--- |
| Empresa activa un nodo | ✅ `/b2b/canecas/nueva` |
| Usuario deposita, rechazo de no apto | ✅ `/garita/[nodo]` con simulador (ahora con recibo, no QR) |
| Bloque al 80 % genera ruta | ✅ simulador «Llenar» + `/b2b/ordenes` |
| Driver abre la puerta, precinto, entrega | ✅ `/driver` |
| Punto 2 pesa, aprueba y se reparte el pago | ✅ `/p2` |
| Certificado REP y reubicación | ✅ `/b2b/certificados`, `/b2b/inteligencia` |
| **Nuevo:** cobrar el recibo y usar el bono | ✅ `/canje`, `/aliado` |

Todo el guion se puede hacer, pero **saltando entre 6 pantallas y 5 usuarios**. Eso es lo que la §5 resuelve.

## 4. Qué falta, por prioridad

**Antes de la demo (obligatorio)**
1. 👤 Contraseña de la base en `backend/services/api/.env`; `migrate`, `seed`, `auth:usuarios`; `AUTH_ENABLED=true`.
2. Ensayo completo con la API real.
3. Commits y PR (backend en rama `seguridad/…`).

**Para que la demo se entienda (muy recomendado)**
4. ✅ Vista de **simulación del recorrido completo** (`/recorrido`).

**Después de la demo**
5. Liquidación a comercios y caja de puntos de canje.
6. Despliegue Render + Vercel con secretos nuevos y rotar la llave secreta de Supabase.
7. Tiempo real, subida de archivos, rutas optimizadas, hardware y MQTT, pagos reales.
8. Pruebas end-to-end, accesibilidad y rendimiento en celulares.

## 5. Ver el proceso de forma visual (`/recorrido`, hecho)

**Hoy:** el proceso existe y funciona, pero repartido. Se ve un pedazo en cada zona (garita,
canje, aliado, driver, Punto 2, empresa) y para seguirlo hay que cambiar de usuario. La intro 3D
explica las partes de la caneca, no el recorrido.

**`/recorrido`** es una vista pública con el modelo 3D que ya existe y tres historias:

1. **Quien recicla:** mete botellas → la pantalla suma «Llevas» → elige dinero o bono → sale el
   recibo → mapa hasta el punto de canje → cobra (o usa el bono en un restaurante).
2. **Logística y empresa:** el bloque se llena → alerta y orden → el driver llega en el mapa →
   abre la puerta trasera (animación del modelo), saca el saco precintado → viaja al Punto 2 →
   pesaje y aprobación → reparto del pago → certificado REP para la empresa.
3. **Comercial:** el comercio recibe el bono → Plastesoro le liquida → la empresa paga la
   suscripción → qué gana cada actor (cifras del modelo de negocio).

Cada paso tiene «Siguiente», reproducción automática (teclas ← → y espacio) y un enlace al **módulo real**
del rol donde ese paso ocurre de verdad. Usa datos de ejemplo para que la presentación siempre salga bien.

**Modelos:** la garita (`frontend/public/modelos/caneca.glb`) y el punto de canje
(`frontend/public/modelos/punto_canje.glb`, 1,4 MB). El punto de canje sale de un modelo generado por IA
(una malla de 1M de triángulos) que `blender/preparar_punto_canje.py` separa por zonas en colecciones
(Estructura, Muebles, Mostrador, Personas, Animables), reduce a ~120k triángulos y exporta con Draco.
Se pinta sin luces porque la iluminación ya viene horneada en su textura.

**Pendiente opcional:** modo «en vivo» que haga las llamadas reales al API desde cada paso.
