# Arquitectura Técnica — Plastesoro (Garita Circular)

> **Reto 2 · Reciclo y Gano · Startup Week Cámara de Comercio de Cartagena**  
> Documento técnico base para el equipo de 5 desarrolladores (MVP de 48 horas).

---

## 1. Arquitectura del Monorepo

El proyecto adopta un **Monolito Modular en TypeScript end-to-end** con límites de dominio estrictos (preparado para evolución hexagonal y orientada a eventos):

| Ruta | Responsabilidad | Stack principal |
| :--- | :--- | :--- |
| `apps/web-b2b` | Consola B2B, mapa de despliegue, Location Intelligence y bóveda de certificados Ley REP | Next.js, Tailwind CSS, Leaflet / MapLibre |
| `apps/mobile-ops` | PWA / app móvil por rol: Ciudadano/Reciclador, Driver y Operario Punto 2 (escáner QR, billetera y tracking) | React / Next.js PWA o Expo |
| `backend/services/api` | Backend API: FSM del lote, Ledger Escrow de doble entrada, Batching geoespacial, RBAC y telemetría | Node.js, NestJS / FastAPI, PostgreSQL + PostGIS, SSE / WebSockets |
| `backend/simulator/edge-bin-sim` | Simulador web o maqueta ESP32-S3 de la Garita Circular (QR dinámico, Edge AI, compuerta y lockers) | TypeScript / ESP32-S3 + TinyML |
| `backend/packages/contracts` | Tipos TypeScript compartidos, eventos de dominio y contratos de API | TypeScript |

---

## 2. Diagrama de Flujo End-to-End

```text
+-----------------------------------+       +----------------------------------------+
|  NODO DE CAPTACIÓN (GARITA 1.60m) |       |        APPS Y CONSOLAS (CLIENTES)      |
|  Smart Lid ESP32-S3 / Simulador   |       |  Consola B2B (apps/web-b2b)            |
|  - Pantalla QR dinámico           |       |  PWA Usuario / Reciclador              |
|  - Cámara TinyML + sensores       |       |  App Driver (Flota + Red abierta)      |
|  - Compuerta motorizada (3-5 s)   |       |  Portal Operario Punto 2               |
|  - 3-4 Lockers verticales         |       +-------------------+--------------------+
|  - Cola offline-first firmada     |                           |
+-----------------+-----------------+                           | HTTPS / WebSocket / SSE
                  | MQTT / HTTP (LTE-M, NB-IoT, LoRaWAN)        |
                  v                                             v
+------------------------------------------------------------------------------------+
|                        API GATEWAY + AUTENTICACIÓN (RBAC)                          |
+-----------------------------------------+------------------------------------------+
                                          |
                                          v
+------------------------------------------------------------------------------------+
|                     BUS DE EVENTOS / MÓDULOS DE DOMINIO                            |
|  [Nodos e IoT]   [Lotes (FSM)]   [Dispatch Híbrido]   [Escrow/Ledger]   [Ley REP]  |
+-----------------------------------------+------------------------------------------+
                                          |
                                          v
+------------------------------------------------------------------------------------+
|          PostgreSQL + PostGIS (ACID + JSONB + Geo)  |  Almacenamiento de objetos   |
+------------------------------------------------------------------------------------+
```

---

## 3. Hardware: Garita Circular (Nodo de Captación ~1.60 m)

![Garita Circular - Nodo de Captación Inteligente](./assets/garita-circular-nodo.jpg)

- **Carcasa:** ~1.60 m de alto, ancha y estable, fabricada en **polímero reciclado por rotomoldeo / madera plástica** (resistente al salitre, sol y lluvia; sin valor de reventa para evitar hurto) con anclaje antivandalismo al piso y sellado IP65.
- **Autonomía y conectividad:** panel solar superior con batería, modo bajo consumo con sensor de presencia, cola local **offline-first** con eventos firmados y llaves de idempotencia (`idempotency_key`), sincronización vía LTE-M / NB-IoT o LoRaWAN (Wi-Fi/hotspot en pruebas).
- **Interacción frontal:** pantalla con *"Alojar producto"* y **QR dinámico firmado** que rota cada pocos segundos para vincular el depósito a la cuenta del usuario.
- **Filtro Edge AI:** sensor capacitivo e inductivo (descarta metales y líquidos) + cámara con visión artificial (**TinyML / TensorFlow Lite**) que clasifica **PET, HDPE, PP o no apto** aunque el envase esté sucio, húmedo o aplastado. Si no es apto, la compuerta motorizada se cierra de **3 a 5 segundos** y emite alarma sonora.
- **Bloques / Lockers verticales en cascada:** 3 a 4 compartimentos internos (Bloque 1: PET, Bloque 2: HDPE, Bloque 3: PP, etc.) con sensores ultrasónicos/ToF de llenado. Al alcanzar el umbral (80 %), el bloque se sella y habilita el siguiente nivel.
- **Acceso trasero de servicio:** puerta trasera con cerradura electrónica que solo abre tras verificación rigurosa desde la App del Driver (identidad, token temporal, geocerca junto al nodo y orden asignada) para retirar los sacos con **precinto QR único**.

---

## 4. Logística Híbrida Elástica ("AWS + Rappi")

1. **Nivel 1 — Flota Propia B2B (`fleet_vehicles`):** las empresas suscriptoras pueden registrar sus propios vehículos para recolectar sus nodos desplegados.
2. **Nivel 2 — Auto-escalado a Red Abierta de Drivers (tipo Rappi):** cuando un nodo/bloque alcanza el **80 %**, la flota propia no da abasto o hay zonas dispersas, el motor de **batching geoespacial** (PostGIS + heurística de cercanía / OR-Tools en producción) agrupa nodos cercanos —incluso de distintas marcas— y asigna la ruta al driver independiente más cercano (motocarro, furgón, fletero o lancha).

---

## 5. Máquina de Estados Finitos (FSM) del Lote y Ledger Escrow

### 5.1 Estados del Lote

```text
CAPTURED_PENDING_AUDIT ──► BLOCK_LOCKED_AWAITING_PICKUP ──► IN_TRANSIT ──► AUDITED_APPROVED ──► SETTLED
         │                              │                       │
         └──────────────────────────────┴───────────────────────┴──► REJECTED / DISPUTED
```

| Transición | Disparador | Validación requerida |
| :--- | :--- | :--- |
| `CAPTURED_PENDING_AUDIT` | Depósito aceptado por la compuerta | QR dinámico válido, foto y clasificación Edge |
| `BLOCK_LOCKED_AWAITING_PICKUP` | Llenado del bloque (80 %) / sellado con precinto | Precinto QR único no utilizado previamente |
| `IN_TRANSIT` | Driver o flota escanea el saco y asume custodia | Driver autenticado + geocerca en radio del nodo |
| `AUDITED_APPROVED` / `REJECTED` | Operario en Punto 2 escanea, pesa y valida pureza | Peso neto, calidad y evidencia fotográfica |
| `SETTLED` | Aprobación en Punto 2 dispara Escrow | **Split Payment** atómico e idempotente por lote |

### 5.2 Ledger Inmutable de Doble Entrada y Seguridad

- **Escrow:** cuentas internas con saldos `EN VALIDACIÓN` y `DISPONIBLE`. Cada movimiento genera registros `append-only` (`HOLD`, `RELEASE`, `REVERSAL`, `PAYOUT`) con **hash encadenado** por evento para trazabilidad auditable **Ley REP (Resolución 1407 de 2018 y Ley 2232 de 2022)**.
- **Trust Score:** historial de pureza por usuario; puntajes altos habilitan adelantos limitados y la evidencia por foto permite penalizar solo al infractor ante contaminación.
- **RBAC estricto (6 roles):** `CITIZEN`, `DRIVER`, `FLEET_OPERATOR`, `VALIDATOR_P2`, `B2B_ADMIN`, `SYSTEM_NODE`.

---

## 6. Modelo de Datos Relacional (PostgreSQL + PostGIS)

Tablas núcleo del sistema:

- `organizations`: clientes B2B, marcas obligadas por Ley REP y plantas transformadoras.
- `nodes`: garitas circulares desplegadas, ubicación geoespacial (`PostGIS`), estado operativo, firmware y propietario/suscripción.
- `node_blocks`: los 3–4 lockers verticales por nodo, polímero asignado, nivel de llenado y estado de bloqueo.
- `users`: ciudadanos, recicladores de oficio, drivers independientes, operadores de flota y validadores de Punto 2 (`role`, `trust_score`).
- `fleet_vehicles`: flota propia registrada por organizaciones B2B (Nivel 1).
- `deposits`: depósitos individuales vinculados a usuario, foto, timestamp, polímero detectado y `idempotency_key`.
- `pickup_orders`: órdenes de recolección agrupadas (*batching*), precinto QR, custodia y ruta asignada.
- `ledger_entries`: libro contable inmutable de doble entrada (`HOLD`, `RELEASE`, `REVERSAL`, `PAYOUT`) con hash encadenado.
- `rep_certificates`: certificados digitales de cumplimiento Ley REP y bono de plástico costero con código de verificación público.

---

## 7. Plan MVP 48 Horas (5 Desarrolladores) y Demo de 3 Minutos

### 7.1 Reparto de responsabilidades

| Rol | Módulo / Entregables |
| :--- | :--- |
| **Backend y datos** | `backend/services/api`: FSM del lote, Ledger Escrow, PostGIS, batching y datos semilla de Cartagena (Bocagrande, Castillogrande, Centro, Getsemaní, La Boquilla) |
| **Frontend Web B2B** | `apps/web-b2b`: consola B2B, mapa interactivo, tarjeta de Location Intelligence y descarga de certificado Ley REP |
| **Móvil / PWA** | `apps/mobile-ops`: vista Usuario (escáner QR, billetera, tracking), vista Driver (rutas agrupadas y precinto) y Portal Punto 2 |
| **IoT y Simulador** | `backend/simulator/edge-bin-sim`: maqueta ESP32 o simulador web con QR dinámico, aceptación/rechazo de compuerta y llenado al 80 % |
| **Negocio y Pitch** | Unit economics, validación con ECA/bodegas, narrativa y guion cronometrado de 3 minutos |

### 7.2 Guion de demo (3 minutos)

1. **0:00 – 0:20:** Problema costero en Cartagena y propuesta *"AWS + Rappi"* de la economía circular.
2. **0:20 – 0:50:** Empresa elige zonas en la Consola B2B y activa un nodo.
3. **0:50 – 1:20:** Usuario escanea QR dinámico y deposita; un objeto no apto dispara rechazo y cierre de compuerta; el depósito válido queda `EN VALIDACIÓN`.
4. **1:20 – 1:45:** El bloque alcanza el **80 %**, dispara alerta y genera ruta agrupada para Driver.
5. **1:45 – 2:10:** Driver abre locker trasero con verificación, escanea precinto (`IN_TRANSIT`) y entrega en Punto 2.
6. **2:10 – 2:40:** Operario en Punto 2 pesa y aprueba; se ejecuta el **Split Payment** (usuario, driver, plataforma).
7. **2:40 – 3:00:** Consola B2B muestra el **Certificado Ley REP** y la recomendación de reubicación de nodos.
