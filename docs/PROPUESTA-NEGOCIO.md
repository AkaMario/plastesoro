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
| **Costo del nodo** | N/A | Muy alto | N/A | COP 1.400.000 nodo completo (600.000 carcasa rotomoldeada + 800.000 módulo Core IP65/solar) |
| **Resistencia a salitre y hurto** | No diseñado | Media | N/A | Polímero reciclado sin valor de reventa + GPS + anclaje |

---

## 3. Ecosistema de Actores y Ciclo Completo

![Plastesoro · Garita Circular - Ecosistema Digital y Logístico](./assets/garita-circular-ecosistema.jpg)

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

## 4. Unit Economics y Estructura de Ingresos (Modelo C v2.2)

> Valores oficiales congelados del **Modelo C v2.2** (Documento Maestro Integral del equipo, 11/12/2026). Reemplazan el modelo anterior de COP 2.400/kg todo incluido. Son supuestos de trabajo para validar en el piloto.

### 4.1 Dos pagadores distintos

| Actor | Qué paga | Qué recibe |
| :--- | :--- | :--- |
| **Comprador industrial (transformadora en Mamonal)** | Resina lavada y clasificada a precio de mercado: **COP 1.173/kg** ponderado. No paga suscripción ni tarifa REP. | Insumo local constante, lavado y trazable. |
| **Patrocinador ambiental / Ley REP (hoteles, comercios, entidades, marcas)** | **Suscripción COP 380.000/nodo/mes** + **Tarifa de Rescate y Lavado REP** por zona: COP 500 (ciudad) / 950 (playa) / 1.350 (caño); promedio **COP 805/kg**. | Trazabilidad auditable lote a lote para Ley REP (Res. 1407) y reubicación inteligente de nodos. |

Costo efectivo por kilo para el patrocinador (depende del volumen recuperado, porque la suscripción es fija):

| Escenario (20 nodos, 90 días) | Renta / kg | Tarifa REP / kg | Total / kg |
| :--- | :---: | :---: | :---: |
| Conservador (12 t) | 1.900 | 805 | **2.705** |
| Base (21 t) | 1.086 | 805 | **1.891** |
| Optimista (30 t) | 760 | 805 | **1.565** |

> No se promete un porcentaje de ahorro frente a gestores tradicionales: no hay cotizaciones verificadas en Cartagena. Es una hipótesis a validar en el piloto.

### 4.2 Unit economics por kilo bruto recibido (COP)

| Concepto | Establecimientos (50 %) | Playas (30 %) | Caños / Manglares (20 %) | Ponderado |
| :--- | :---: | :---: | :---: | :---: |
| Aprovechamiento neto (sin icopor, tras merma) | 92,0 % | 85,0 % | 78,0 % | 87,1 % |
| **Ingreso 1: Venta de resina lavada (Mamonal)** | 1.343 | 1.088 | 874 | **1.173** |
| **Ingreso 2: Tarifa patrocinador REP** | 500 | 950 | 1.350 | **805** |
| **(=) Ingreso variable total** | **1.843** | **2.038** | **2.224** | **1.978** |
| (-) Pago base reciclador (60 % de la resina neta) | -806 | -653 | -524 | -704 |
| (-) Bono ambiental patrocinado (100 % al reciclador) | 0 | -300 | -500 | -190 |
| **(=) Pago total al reciclador** | **806** | **953** | **1.024** | **894** |
| (-) Lavado ECA + flete driver | -350 | -580 | -730 | -495 |
| (-) Reserva de fraude + dispersión Nequi/Daviplata *(supuesto)* | -75 | -75 | -75 | -75 |
| (-) Provisión racha híbrida (bono 30 días) | -20 | -20 | -20 | -20 |
| **(=) Margen de contribución / kg** | **+592** | **+410** | **+375** | **+494** |

### 4.3 CAPEX, OPEX y capital de trabajo

| Parámetro | Valor v2.2 | Valor anterior (deprecado) |
| :--- | :---: | :---: |
| Nodo completo (CAPEX) | **COP 1.400.000** (600.000 carcasa + 800.000 módulo Core IP65/solar) | ~1.100.000 |
| Setup fee por nodo | **COP 450.000** | 1.500.000 |
| Suscripción B2B | **COP 380.000 / nodo / mes** | 100.000 |
| Ingreso por kilo | **Resina 1.173 + Tarifa REP 805** | 2.400 único |
| Reserva fraude + dispersión | **COP 75 / kg** (estrés validado hasta 200) | 200 |
| OPEX red y campo | **COP 4.500.000 / mes** (técnico con prestaciones 2,6 M + mantenimiento 0,9 M + cloud/SIM/admin 1,0 M) | 2.000.000 |
| Capital de trabajo (ciclo de 15 días) | **COP 4.500.000 – 5.000.000** | No contemplado |

Capital de trabajo: antes de cobrar la resina a Mamonal se adelantan el pago al reciclador, el flete y el lavado. Base (60 % de adelanto): **COP 3,61 M**; con racha de 7 días (70 %): **COP 3,92 M**; con racha y +15 % de volumen: **COP 4,51 M**.

Piloto de 20 nodos: CAPEX **COP 28 M** − setup fee **COP 9 M** = exposición neta **COP 19 M**.

### 4.4 Proyección a 90 días (20 nodos)

| Escenario | Volumen | Ingresos | EBITDA | Margen EBITDA | Payback (COP 19 M) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Base (con suscripción)** | 21,0 t | 64.338.000 | **19.675.848** | **30,6 %** | **86,9 días** |
| Base + rachas (+15 % volumen) | 24,15 t | 70.568.700 | 21.230.100 | 30,1 % | 81,0 días |
| Conservador | 12,0 t | 46.536.000 | 15.228.000 | 32,7 % | 112,3 días |
| Estrés: precio PET −25 % | 21,0 t | 58.179.750 | 17.210.700 | 29,6 % | 99,4 días |
| Estrés: +12 pp de merma | 21,0 t | 60.966.240 | 18.325.296 | 30,1 % | 93,3 días |
| **Piso (sin suscripción)** | 21,0 t | 41.538.000 | **−3.126.000** | −7,5 % | Equilibrio en 27,3 t / trimestre (15,2 kg/nodo/día) |

Sensibilidad de la reserva de fraude + dispersión (escenario base):

| Supuesto | Margen / kg | EBITDA 90 días | Margen EBITDA | Payback |
| :--- | :---: | :---: | :---: | :---: |
| COP 75 / kg (base) | +494,1 | 19.675.848 | 30,6 % | 86,9 días |
| COP 150 / kg | +419,1 | 18.100.848 | 28,1 % | 94,5 días |
| COP 200 / kg (techo) | +369,1 | 17.050.848 | 26,5 % | 100,3 días |

> Cifras de EBITDA, antes de impuestos y depreciación. En Régimen Simple de Tributación la carga estimada es ~2 %–5 % de los ingresos brutos. La suscripción B2B es el ancla financiera: cubre el OPEX fijo y aporta más del 100 % del EBITDA base (COP 22,8 M frente a 19,7 M, 115,9 %). Sin suscripción, el trimestre cierra en −COP 3,13 M y el equilibrio requiere 27,3 t.
>
> Las filas distintas de la base se calcularon con el margen redondeado de COP 494/kg; con el valor exacto (494,088) la diferencia es menor a 0,01 % (por ejemplo, 21.232.225 en lugar de 21.230.100 en «Base + rachas»).

### 4.5 Racha híbrida (gamificación)

Las rachas exigen peso mínimo validado y se reinician a 0 si un lote es rechazado en ECA.

| Hito | Requisito | Beneficio | Costo |
| :--- | :--- | :--- | :--- |
| 7 días | ≥ 3 kg acumulados | Adelanto del escrow sube de 60 % a 70 % | Sin impacto en margen; +COP 312.771 de capital de trabajo por ciclo |
| 14 días | ≥ 8 kg acumulados | Cupón en comercios aliados | Financiado por el comercio aliado |
| 30 días | ≥ 20 kg acumulados | Bono de COP 40/kg sobre ~40 % de los kilos | Provisión conservadora de COP 20/kg sobre el volumen total (esperado: 40 × 40 % = COP 16/kg) |

Punto de equilibrio: **+4,0 %** de kilos (+283 kg/mes en 20 nodos) sin costo fijo de alianzas; **+8,4 %** (+587 kg/mes) con COP 150.000/mes de gestión de alianzas.

---

## 5. Rentabilidad Real para el Reciclador (6 Fuentes de Ingreso)

> *"Plastesoro no le paga al reciclador por botella: le da un trabajo con varios ingresos."*

Un buen día recogiendo botellas en la playa suele dejar **menos de COP 20.000/día** en manos del intermediario. Plastesoro integra al reciclador de oficio como socio del ecosistema combinando **6 fuentes de ingreso**:

1. **Kilo depositado:** 60 % del valor neto de la resina, sin intermediarios: ~COP 806/kg en ciudad, 653/kg en playas y 524/kg en caños.
2. **Bono de plástico del mar:** COP 300/kg en playas y 500/kg en caños, pagado por el patrocinador REP (pago total: 953/kg en playas y 1.024/kg en caños).
3. **Guardián de canecas:** ingreso fijo mensual por cuidar un grupo de nodos en su zona (financiado con la suscripción B2B).
4. **Recogida en hoteles y comercios:** cobro de servicio de recolección de plástico limpio concentrado + pago por kilo.
5. **Driver:** recolección de lockers llenos en motocarro, triciclo o lancha cobrando el flete de ruta agrupada.
6. **Tarifa de aprovechamiento (Decreto 596 de 2016):** al organizarse en asociación, Plastesoro entrega el registro verificable de toneladas necesario para cobrar la tarifa incluida en la factura de aseo.

### Ejemplo ilustrativo mensual: reciclador con motocarro en La Boquilla

| Fuente de ingreso | Cálculo ejemplo | COP / mes |
| :--- | :--- | :---: |
| Kilo depositado (pago base playa) | 600 kg propios × COP 653 | 391.800 |
| Bono plástico del mar | 600 kg × COP 300 | 180.000 |
| Guardián de canecas *(aún no costeado en el OPEX v2.2)* | 5 canecas × COP 50.000 | 250.000 |
| Recogida en hoteles | 3 hoteles × COP 150.000 | 450.000 |
| Flete como driver | 1.500 kg × COP 300 (tarifa de driver del API) | 450.000 |
| Tarifa de aprovechamiento (Decreto 596) | Según toneladas registradas en asociación | Variable |
| **Total aproximado** | | **≈ 1.721.800** |

> **Guardián de canecas:** aún no está costeado en el OPEX v2.2. Pagarlo en los 20 nodos (4 guardianes × 5 canecas × COP 50.000 = COP 1.000.000/mes, COP 3.000.000/trimestre) baja el EBITDA base de COP 19.675.848 a **COP 16.675.848 (25,9 %)** y sube el payback de 86,9 a **102,5 días**. El negocio sigue siendo rentable.

---

## 6. Roadmap de Escalamiento

| Fase | Horizonte | Alcance | Hitos clave |
| :--- | :--- | :--- | :--- |
| **Fase 1: Cartagena** | 0 – 12 meses | Piloto de 10–30 nodos en playas, caños y hoteles; 1–2 transformadores en Mamonal; 1–2 Puntos 2 | Primer certificado Ley REP real, pagos reales, nodo v2 IP65 solar |
| **Fase 2: Caribe** | 12 – 30 meses | Barranquilla, Santa Marta, San Andrés y otras zonas costeras (100–300 nodos) | Red de drivers consolidada, batching optimizado (OR-Tools), más marcas |
| **Fase 3: LatAm** | 30+ meses | Países con Ley REP y turismo costero (Perú, México, Ecuador, Centroamérica) | Adaptación regulatoria y fabricación local de nodos |
