# Caneca Plastesoro v2: guía de piezas

## Archivos
- `plastesoro_caneca.blend`: modelo editable, organizado en colecciones, con la animación del ciclo en la línea de tiempo.
- `plastesoro_caneca_web.glb`: modelo completo para la web, con la animación incluida.
- `plastesoro_caneca_web_corte.glb`: el mismo modelo con la carcasa cortada (vista interna, como la imagen de referencia).
- `build_caneca_v2.py`: reconstruye todo desde cero (`blender -b --factory-startup -P build_caneca_v2.py`).
- `renders/`: vistas de revisión.

Medidas en metros: 0,62 de ancho, 0,56 de fondo y 1,55 de alto, más el panel solar. El frente mira a -Y en Blender.

## Colecciones
| Colección | Contenido |
|---|---|
| 00_Referencia_Tripo | Modelo original, excluido y desplazado a un lado |
| 01_Estructura | Cuerpo_Inferior cónico (tipo caneca) con paneles hundidos al frente y a los lados, Labio_Union, Cuerpo_Cabeza con techo biselado, Carcasa_Verde en banda diagonal, Zocalo_Base con patas. Hueco trasero para la puerta |
| 02_Panel_Solar | Panel (vacío `Panel_Solar`) con marco, celdas y soportes |
| 03_Frente_Pantalla_Escaneo | Carcasa de la pantalla, vidrio, "Alojar producto", QR, esquinas de escaneo, puntos verdes, celular |
| 04_Compuerta_Boca | Túnel y marco de la boca, LED azul, tambor cromado con cuchara, cámara Edge AI, LEDs verde y rojo |
| 05_Interior_Tolva_Sensores | Tolva, desviador clasificador, electrónica, batería, repisa, panel verde y sensores de llenado |
| 06_Lockers | Cajones PET, HDPE y PP con muesca, etiqueta, guías y cerrojos |
| 07_Canecas_Internas | Las 2 canecas grises de abajo |
| 08_Puerta_Trasera | Puerta, cerradura electrónica, NFC, manija, bisagras |
| 09_Anclajes | Placas y pernos al piso |
| 10_Botellas | 6 envases por cajón (hijos del cajón) y `Botella_Demo_Animacion` |
| 11_Logo | Logo Plastesoro: placa verde oscura, "P" de flecha y texto "lastesoro" |

Todo cuelga de `Plastesoro_Caneca_Raiz`.

## Cómo se ve el interior
Todo el mecanismo está modelado dentro de la caneca. Para mostrarlo hay dos opciones:

1. **Vista en corte (recomendada):** las piezas exteriores tienen un modificador `Vista_Corte`, apagado por defecto. En Blender se encienden esos modificadores; en la web se carga `plastesoro_caneca_web_corte.glb` o se usa un plano de recorte (clipping plane) sobre la carcasa.
2. **Rayos X:** en la web, bajar la opacidad de los materiales `Plastico_Azul` y `Plastico_Verde` para ver el mecanismo a través de la carcasa.

## Animación incluida (24 fps, cuadros 1 a 165)
| Cuadro | Marcador | Qué pasa |
|---|---|---|
| 1 | 1_Botella_entra | La botella entra a la cuchara del tambor |
| 20 | 2_Escaneo | Escaneo (en la web: encender el LED azul y validar) |
| 24 | 3_Tambor_suelta | El tambor gira -180° y suelta la botella adentro |
| 44 | 4_Cae_al_cajon | El desviador se inclina y la botella cae al cajón PET; el tambor vuelve |
| 100 | 5_Driver_abre_puerta | La puerta trasera se abre 100° |
| 135 | 6_Saca_cajon | El cajón PET sale 0,40 m con la botella |

En Three.js, el GLB trae esta animación como un clip; se reproduce con `AnimationMixer`. También se puede animar cada pieza a mano:

| Objeto | Movimiento |
|---|---|
| `Compuerta_Tambor` | Rotación en X: 0 = cuchara al usuario, -180° = suelta adentro |
| `Desviador_Clasificador` | Rotación en X: dirige el producto a su cajón |
| `Locker_1_PET`, `Locker_2_HDPE`, `Locker_3_PP` | Traslación hacia atrás, 0 a 0,40 m |
| `Puerta_Trasera` | Rotación desde la bisagra izquierda, 0 a 105° |
| `Cerrojo_Locker_N_Pasador` | Traslación en X (bloqueo del cajón) |

Estados por material o visibilidad: `LED_Escaneo_Barra` (escaneando), `LED_Estado_Verde` (aceptado), `LED_Estado_Rojo` (rechazo: emisión en 0, subirla al rechazar), `Cerradura_Lector_NFC` (verificación del driver).

## Ejes en la web
El GLB usa Y hacia arriba. De Blender a Three.js: X sigue siendo X, Z pasa a Y, y +Y pasa a -Z. Un cajón que sale en +Y en Blender se mueve en -Z en la web, y la puerta que gira en Z gira en Y.
