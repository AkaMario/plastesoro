# Propuesta de Negocio y Unit Economics — Plastesoro

> **Reto 2 · Reciclo y Gano · Startup Week Cámara de Comercio de Cartagena**  
> *"Lo que el mar trae, Cartagena lo convierte en tesoro."*  
> **Nota:** las cifras económicas presentadas son supuestos de trabajo para validación en piloto y hackatón.

---

## 1. Contexto y Problema en Cartagena

Cartagena pierde plástico en playas, caños, canales y zonas turístico-costeras (Bocagrande, La Boquilla, Centro Histórico, Caño Juan Angola). Ese material llega sucio, húmedo, aplastado y sin etiqueta, por lo que los sistemas tradicionales no lo capturan.

Al mismo tiempo:
- La **industria transformadora de Mamonal** (Esenttia, Ajover, Polyban, entre otras) requiere materia prima recuperada con calidad y origen trazables.
- Las **marcas obligadas por la Ley REP** (**Resolución 1407 de 2018** y **Ley 2232 de 2022**) necesitan demostrar cumplimiento con evidencia verificable.

**Cambio de paradigma:** tratamos el plástico como **materia prima en custodia (Escrow)** desde el segundo en que entra al nodo: cada kilo tiene dueño, estado, ubicación, evidencia fotográfica y destino.

---

## 2. Comparativa frente al Estado del Arte

| Criterio | EcoShute | Ecobot / RVM tradicionales | Plastic Bank | **Plastesoro (Reciclo y Gano)** |
| :--- | :--- | :--- | :--- | :--- |
| **Entorno objetivo** | Edificios y oficinas cerradas | Centros comerciales controlados | Comunidades con centros de acopio | Playas, caños, canales y zonas turísticas |
| **Material sucio/aplastado** | Baja tolerancia | Muy baja (exige botella intacta y código legible) | Alta (validación manual) | Alta: Edge AI + sensores, sin código de barras |
| **Pago al usuario** | Limitado | Inmediato pero con rechazos frecuentes | Con retraso vía centro de acopio | Escrow condicionado a auditoría + adelantos por Trust Score |
| **Carga operativa fija** | Media | Alta (mantenimiento de máquinas costosas) | Alta (centros físicos) | Baja: nodos en plástico reciclado + red variable de drivers |
| **Trazabilidad** | Básica | Básica | Alta | Alta: precinto QR + ledger encadenado para Ley REP |
| **Costo del nodo** | N/A | Muy alto | N/A | ~COP 450.000 – 600.000 estructura (rotomoldeo) |
| **Resistencia a salitre y hurto** | No diseñado | Media | N/A | Polímero reciclado sin valor de reventa + GPS + anclaje |

---

## 3. Ecosistema de Actores y Ciclo Completo

![Garita Circular - Ecosistema Digital y Logístico](./assets/garita-circular-ecosistema.jpg)

1. **Empresa B2B (despliega y mide):** elige zonas en el mapa, paga activación/suscripción, monitorea telemetría en vivo, consulta *Location Intelligence* (con reubicación en un clic) y descarga certificados Ley REP.
2. **Usuario / Turista / Reciclador de oficio (deposita):** escanea el QR dinámico de la caneca, deposita el envase y sigue el lote tipo paquete (`Depositado` → `En camino con driver` → `Aprobado en planta` → `Saldo disponible` vía Nequi, Daviplata, corresponsal o cupones).
3. **Driver independiente o Flota propia (recoge):** recibe rutas agrupadas por cercanía (incluso de varias marcas), abre el locker trasero con verificación rigurosa, escanea el precinto QR del saco y cobra el flete al aprobarse la entrega.
4. **Punto 2 — ECA o planta transformadora (valida):** escanea el saco, registra peso neto y calidad, y dispara el **Split Payment** automático al aprobar el lote.

### Ejemplo de Reporte de Inteligencia de Zonas

| Zona | Rendimiento ejemplo | Decisión en consola |
| :--- | :--- | :--- |
| Bocagrande · playa | 380 kg/mes | **Óptima** |
| La Boquilla · playa | 260 kg/mes | **Buena** |
| Getsemaní · zona turística | 190 kg/mes | **Media** |
| Manga · calle residencial | 40 kg/mes | **Mover** (reubicación en 1 clic) |

---

## 4. Unit Economics y Estructura de Ingresos

### 4.1 Fuentes de ingreso de la plataforma (supuestos)

1. **Setup Fee / Activación por nodo:** **COP 1.500.000** (cubre hardware ~COP 1.100.000, instalación y activación; traslada el CAPEX al cliente B2B).
2. **Pago por kilo validado:** **COP 2.400 / kg** todo incluido (materia prima, logística y certificación Ley REP).
3. **Suscripción a Analítica de Zonas:** **COP 100.000 / nodo / mes**.
4. **Ingresos secundarios:** datos agregados de impacto y cupones patrocinados por comercios aliados.

### 4.2 Reparto por cada kilo validado (COP 2.400)

| Concepto | COP / kg | Participación |
| :--- | :---: | :---: |
| Pago al usuario o reciclador | 900 | 37,5 % |
| Flete del driver | 350 | 14,6 % |
| Operación del Punto 2 (lavado, pesaje, validación) | 250 | 10,4 % |
| Comisiones de pago y costos de ledger | 100 | 4,2 % |
| Reserva de calidad y fraude | 200 | 8,3 % |
| **Margen bruto de Plastesoro** | **600** | **25,0 %** |
| **Total cobrado a la empresa B2B** | **2.400** | **100,0 %** |

### 4.3 Escenarios mensuales por nodo (supuestos)

| Escenario | Kg / nodo / mes | Margen por kg | Margen mensual | Con suscripción (COP 100.000) |
| :--- | :---: | :---: | :---: | :---: |
| Bajo | 100 kg | COP 600 | COP 60.000 | COP 160.000 |
| Medio | 200 kg | COP 600 | COP 120.000 | COP 220.000 |
| Alto (zona caliente) | 400 kg | COP 600 | COP 240.000 | COP 340.000 |

---

## 5. Rentabilidad Real para el Reciclador (6 Fuentes de Ingreso)

> *"Plastesoro no le paga al reciclador por botella: le da un trabajo con varios ingresos."*

Un buen día recogiendo botellas en la playa suele dejar **menos de COP 20.000/día** en manos del intermediario. Plastesoro integra al reciclador de oficio como socio del ecosistema combinando **6 fuentes de ingreso**:

1. **Kilo depositado:** pago directo de COP 900/kg aprobado, sin intermediarios.
2. **Bono de plástico del mar:** sobreprecio pagado por marcas que certifican plástico recuperado de playas y caños.
3. **Guardián de canecas:** ingreso fijo mensual por cuidar un grupo de nodos en su zona (financiado con la suscripción B2B).
4. **Recogida en hoteles y comercios:** cobro de servicio de recolección de plástico limpio concentrado + pago por kilo.
5. **Driver:** recolección de lockers llenos en motocarro, triciclo o lancha cobrando el flete de ruta agrupada.
6. **Tarifa de aprovechamiento (Decreto 596 de 2016):** al organizarse en asociación, Plastesoro entrega el registro verificable de toneladas necesario para cobrar la tarifa incluida en la factura de aseo.

### Ejemplo ilustrativo mensual: reciclador con motocarro en La Boquilla

| Fuente de ingreso | Cálculo ejemplo | COP / mes |
| :--- | :--- | :---: |
| Kilo depositado | 600 kg propios × COP 900 | 540.000 |
| Bono plástico del mar | 600 kg × COP 300 | 180.000 |
| Guardián de canecas | 5 canecas × COP 50.000 | 250.000 |
| Recogida en hoteles | 3 hoteles × COP 150.000 | 450.000 |
| Flete como driver | 1.500 kg × COP 350 | 525.000 |
| Tarifa de aprovechamiento (Decreto 596) | Según toneladas registradas en asociación | Variable |
| **Total aproximado** | | **≈ 1.945.000** |

---

## 6. Roadmap de Escalamiento

| Fase | Horizonte | Alcance | Hitos clave |
| :--- | :--- | :--- | :--- |
| **Fase 1: Cartagena** | 0 – 12 meses | Piloto de 10–30 nodos en playas, caños y hoteles; 1–2 transformadores en Mamonal; 1–2 Puntos 2 | Primer certificado Ley REP real, pagos reales, nodo v2 IP65 solar |
| **Fase 2: Caribe** | 12 – 30 meses | Barranquilla, Santa Marta, San Andrés y otras zonas costeras (100–300 nodos) | Red de drivers consolidada, batching optimizado (OR-Tools), más marcas |
| **Fase 3: LatAm** | 30+ meses | Países con Ley REP y turismo costero (Perú, México, Ecuador, Centroamérica) | Adaptación regulatoria y fabricación local de nodos |
