# Preguntas técnicas probables (jurado) y cómo responderlas

Guía para la presentación. Cada respuesta separa **lo que ya funciona en el software** de **lo que
es diseño del hardware** (la garita física no está construida: hoy la reemplaza el simulador).
Decir esa diferencia con seguridad da más confianza que exagerar.

Leyenda: 🟢 funciona hoy en el código · 🔵 diseño acordado, falta construirlo

---

## 1. Energía y hardware

**¿Cómo se comunica el panel solar con la pantalla?**
El panel no «habla» con la pantalla: le da energía. 🔵 La ruta es panel solar → controlador de
carga MPPT → batería (LiFePO4) → convertidores a 5 V/12 V → computador de la garita, pantalla,
impresora y sensores. Un medidor de batería (tipo INA219/INA226, por I²C) le dice al computador
cuánta carga queda, y ese porcentaje viaja al backend en cada telemetría (`batteryPct`). 🟢 Con
menos de 20 % la API abre una alerta de batería baja (crítica con menos de 10 %).

**¿Qué computador lleva la garita?**
🔵 Un computador pequeño (Raspberry Pi) como «cerebro»: pantalla táctil, impresora térmica, cámara
y módem LTE-M. Los sensores y el motor de la compuerta los maneja un microcontrolador (ESP32), que
responde en tiempo real y gasta poco. (Ojo: `ARQUITECTURA.md` menciona ESP32-S3 y `CONTEXTO.md`
Raspberry Pi; esta respuesta une las dos.)

**¿Cómo sabe qué plástico es y cuánto pesa?**
🔵 Cámara con un modelo de visión pequeño (TensorFlow Lite) que clasifica PET, HDPE, PP o «no
apto», más sensor inductivo/capacitivo que descarta metal y líquidos, y una celda de carga que
pesa cada envase. Si no es apto, la compuerta se cierra 3–5 s. 🟢 El backend ya recibe el depósito
con polímero, peso y motivo de rechazo, y la bitácora guarda cada rechazo (`GATE_REJECTED`).

**¿Y si alguien mete piedras o arena para que pese más?**
Tres barreras: 🔵 la cámara y el sensor en la boca; 🟢 el Punto 2 vuelve a pesar y audita cada lote
(si el peso real es menor, se paga proporcional); 🟢 el *trust score* baja a quien se señala como
infractor y un lote rechazado devuelve el dinero al fondo.

## 2. Datos: de la garita al backend

**¿Cómo envía los datos al backend?**
🟢 Hoy por HTTPS: cada petición va firmada con HMAC (`x-node-id`, `x-node-timestamp`,
`x-node-signature`), vale ±300 s y una sola vez, así nadie puede repetirla ni falsificarla. Cada
depósito lleva además su propia firma y una llave de idempotencia (si llega dos veces, cuenta una).
🔵 En producción: módem **LTE-M** (red celular de bajo consumo) → broker **MQTT** administrado
(EMQX/HiveMQ) por **TLS 8883**, con certificado por garita. 🟢 El worker de la API ya se suscribe a
`plastesoro/nodes/+/telemetry` y `plastesoro/nodes/+/deposits` y exige la misma firma.

**¿Y si se cae el internet?**
🔵 La garita guarda los eventos firmados en una cola local y los envía cuando vuelve la señal.
🟢 El backend está listo para eso: la llave de idempotencia evita duplicados y cada evento trae
la hora en que ocurrió (`capturedAt`/`reportedAt`), no la hora en que llegó. El recibo se imprime
igual, sin conexión.

**¿Cada cuánto manda datos?**
🔵 Telemetría (llenado de cada bloque, batería) cada pocos minutos o al cambiar algo; los depósitos
al instante. 🟢 La API registra `last_seen_at` y la consola muestra la «última señal» de cada
garita, así se nota cuando una deja de reportar.

## 3. Alertas

**¿Cómo se avisa que la caneca está llena?**
🟢 Cada bloque tiene su nivel de llenado (`fill_ratio`), que llega por la telemetría del sensor
ultrasónico/ToF 🔵 o se calcula con el peso de los depósitos. Al llegar al **80 %**:
1. El bloque se **sella** y su lote pasa a «esperando recolección» con un precinto único `PS-…`.
2. Se encola el **despacho**: agrupa las garitas llenas a **≤3 km** (máximo 4 por ruta) y crea una
   orden de recolección.
3. La orden va a la **flota propia** de la empresa o, si no tiene, a la **red abierta de drivers**,
   que la ven en su app.
4. El driver abre la puerta trasera con un token de **120 s** y solo si está a **≤100 m** (geocerca);
   escanea el precinto y el lote pasa a «en tránsito».

**¿Cómo funcionan las alertas en general?**
🟢 Hay una tabla `alerts` con tipo, gravedad (INFO, WARN, CRITICAL), garita u organización y
estado (abierta/resuelta). Una llave de deduplicación evita repetir la misma alerta mientras siga
abierta (una sola de «batería baja» por garita, aunque la telemetría llegue cada minuto). Tipos
de hoy: batería baja, mantenimiento abierto, lote rechazado o en disputa, retiro fallido. La
empresa las ve en `/b2b/alertas` y operación en `/admin`. Además cada garita tiene su **bitácora**
inmutable (sellados, vaciados, puerta abierta o denegada, rechazos, batería, mantenimientos).

**¿Llegan como notificación al celular?**
Hoy no: las pantallas consultan cada 10–30 s (la app del driver cada 10 s). 🔵 Siguiente paso:
notificaciones push y tiempo real (SSE/WebSocket). Es honesto decirlo así.

## 4. Zonas y concentración de basura

**¿Cómo saben dónde hay más basura?**
🟢 De tres formas, en `/b2b/inteligencia`:
1. **Mapa de calor real:** divide la ciudad en celdas de ~440 m y suma depósitos y kilos de los
   últimos N días (PostGIS).
2. **Rendimiento por zona:** kilos por garita en cada zona; muestra dónde rinde más una garita.
3. **Garitas con poco uso:** las que reciben pocos depósitos, candidatas a moverse. 🟢 Ahora se
   pueden mover desde la consola (`PATCH /nodes/:id`) y la zona se recalcula sola.

Además, 🟢 la capa de **zonas prioritarias** estima dónde se acumula plástico antes de tener
garitas: cruza lugares reales de OpenStreetMap (mercados, playas, terminales, comercios, parques,
orillas de caños y ciénagas, avenidas) con pesos (por ejemplo, un mercado pesa más que un parque)
y con el llenado de las garitas que ya existen.

**¿Qué es una zona?**
🟢 Un polígono geográfico (PostGIS) con un tipo (playa, caño, centro…) y un **multiplicador**: el
plástico recogido en un caño vale más (por ejemplo ×1,55) porque sacarlo de ahí es más urgente.
Al crear o mover una garita, la zona se asigna sola según el punto.

## 5. Dinero y confianza

**¿Cómo garantizan que el dinero no se pierde ni se altera?**
🟢 Ledger de **doble entrada**: cada movimiento suma cero entre cuentas, no se puede editar ni
borrar (triggers de solo inserción) y cada asiento está encadenado con un hash, como un
blockchain privado. `GET /ledger/verify` recalcula la cadena completa. Montos en pesos enteros.

**¿Cómo cobra quien recicla si no tiene celular?**
🟢 La garita imprime un recibo con código `R-XXXX-XXXX` (código de barras que lee cualquier lector
de caja). Lo cobra en un punto de canje en efectivo, o lo cambia por un bono con +20 % para
comercios aliados. Vence a los 20 días.

**¿Quién paga todo?**
Las empresas obligadas por la Ley REP pagan la instalación y una mensualidad por garita y un precio
por kilo; a cambio reciben un **certificado Ley REP verificable** con trazabilidad de cada lote.

**¿Ya mueven dinero real?**
No, a propósito: los retiros funcionan en *sandbox* y la API se niega a arrancar con llaves de
producción. Activar pagos reales (Wompi) requiere al representante legal.

## 6. Seguridad y datos personales

- 🟢 Login con Supabase (JWT) y permisos por rol en la API: cada persona solo ve lo de su
  organización. La API desplegada ya exige sesión.
- 🟢 Ley 1581: nunca se guarda el número de documento completo, solo un hash y los 4 últimos
  dígitos; los datos de pago van cifrados (AES-256-GCM).
- 🟢 Toda acción administrativa (activar, mover una garita, aprobar identidad…) queda en una
  bitácora inmutable con quién, cuándo, antes y después.

## 7. Infraestructura

- Front: Next.js en Vercel. API: NestJS en Render (Node). Base: Supabase (PostgreSQL + PostGIS).
- 🟢 CI en GitHub: cada cambio corre pruebas de integración contra una base temporal.
- Escala: la API no guarda estado; se puede replicar. Para muchas garitas se suma Redis (cola) y el
  worker MQTT, que ya están definidos en `render.yaml` pero no están encendidos en la demo.

## 8. Preguntas difíciles (y respuesta corta)

| Pregunta | Respuesta |
| :--- | :--- |
| ¿Cuánto cuesta una garita? | Ver [PROPUESTA-NEGOCIO.md](./PROPUESTA-NEGOCIO.md); la empresa paga instalación y mensualidad, no la ciudad. |
| ¿Y el vandalismo? | Carcasa cerrada, puerta trasera solo con token del driver y geocerca, el dinero nunca está dentro de la garita (es un recibo). |
| ¿Qué pasa si el lote se rechaza? | Quien recicló ya cobró; el fondo de la plataforma absorbe la pérdida y baja el *trust score* del infractor. |
| ¿Por qué no una app con QR? | En la playa mucha gente no tiene datos ni quiere instalar nada; el recibo impreso funciona para todos. |
| ¿Está construida la garita? | No todavía: hay modelo 3D, simulador y todo el backend que la garita usará. Lo siguiente es el prototipo físico. |
