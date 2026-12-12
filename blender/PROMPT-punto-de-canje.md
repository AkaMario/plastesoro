# Prompt para generar el «Punto de canje» en Blender

Copia desde «Eres un artista 3D» hasta el final y pégalo en Gemini. Adjunta también
`PROYECTO-HACKA/modelo/construir_laboratorio.py` y `PROYECTO-HACKA/modelo/vista_previa.png` para que copie el estilo.

---

Eres un artista 3D y programador de Blender (Python `bpy`, Blender 4.x/5.x). Escríbeme **un solo script
de Python** llamado `construir_punto_canje.py`. Al ejecutarlo con
`blender -b -P construir_punto_canje.py` debe construir desde cero una escena y guardarla como
`punto_canje.blend`. También debe exportar `punto_canje.glb` (glTF binario, modificadores aplicados) y
hacer un render de comprobación `vista_previa_canje.png`.

## Estilo (igual al laboratorio que te adjunto)

- **Diorama isométrico:** un cuarto abierto con **piso y solo dos paredes** (izquierda y fondo), visto desde
  una esquina a unos 35°, como una maqueta. Piso de 8 × 8 m centrado en el origen y paredes de 4,6 m de alto
  y 0,2 m de grosor (pared izquierda en x = −4,1 y pared del fondo en y = 4,1). El borde superior de las
  paredes va en gris claro.
- **Low-poly limpio:** formas simples (cajas con bisel pequeño, cilindros), materiales Principled BSDF
  mates, sin texturas de imagen salvo el logo. Todo debe verse bien en la web (menos de 60 000 triángulos).
- Usa los **mismos ayudantes** del script adjunto: `mat()`, `caja()`, `cilindro()`, `esfera()`, `plano()`,
  `texto()`, `tubo()`. Ponle a cada objeto un nombre en español con prefijo por zona (`Mostrador_`,
  `Estante_`, `Escaner_`, `Pantalla_`, `Logo_`, `Caja_`, `Cajera_`, `Cliente_`, `Recibo_`, `Bono_`).
  Así luego los animo desde la web.

## Qué es

Es un **punto de canje de Plastesoro** en Cartagena (Colombia), un local de barrio pequeño, limpio y
moderno. Las personas que reciclan llegan con un **recibo impreso** que les dio la caneca inteligente. La
cajera escanea el código de barras del recibo, lo valida en su computador y entrega **efectivo** o imprime
un **bono** para restaurantes aliados.

## Paleta de marca

- Verde marca (paredes y mueble principal): `#0D5B3A`
- Verde oscuro: `#0A3D2E`
- Verde claro de acento (luces, detalles, logo): `#9BE59A`
- Verde mar: `#14A0AA`
- Dorado del bono: `#E8B04A`
- Blanco hueso (piso y mostrador superior): `#F4F1EA`
- Madera clara reciclada (estantes): `#C9A57A`

Paredes en verde marca, piso de baldosa clara con una franja verde mar en el perímetro.

## Logo

El logo es una **«P» hecha con una flecha de reciclaje**: un trazo grueso que sube por el tallo, da la vuelta
como la panza de la P y termina en una punta de flecha triangular que apunta de vuelta al tallo. Al lado va
el texto **«lastesoro»**, de modo que se lee «Plastesoro». Modélalo con una curva con grosor (bevel) para la
P y un objeto de texto extruido para «lastesoro», en verde claro `#9BE59A` con **emisión suave** (letrero de
neón).

- **Letrero grande** en la pared del fondo, arriba y centrado: `Logo_Letrero`.
- **Logo pequeño** al frente del mostrador: `Logo_Mostrador`.
- **Texto** «PUNTO DE CANJE» debajo del letrero grande, en blanco.

## Elementos (con posiciones aproximadas)

1. **Mostrador en L** (`Mostrador_`), centro-derecha, de unos 2,6 m × 0,7 m y 1,05 m de alto. Frente verde
   marca con una franja de luz verde claro abajo y tapa blanco hueso. El logo pequeño va al frente.
2. **Escáner de recibos** (`Escaner_`) sobre el mostrador: un lector de códigos de barras de mano en su
   base, con un **haz rojo** (plano emisivo rojo y semitransparente) que apunta hacia abajo. Al lado, un
   pequeño **lector de mesa** con ventana de vidrio.
3. **Computador de la cajera** (`Pantalla_Cajero`): un monitor sobre el mostrador mirando hacia la cajera.
   En pantalla, una interfaz simple hecha con planos y textos: título «Cobrar recibos», una fila «R-7KQ4-M2XP ·
   Válido · $3.400» con un chulo verde y un botón grande verde «Entregar efectivo».
4. **Pantalla para el cliente** (`Pantalla_Cliente`) mirando hacia el público, con «Tu recibo vale
   $3.400» en grande.
5. **Impresora térmica** (`Impresora_Bono`) pequeña, con un **bono** dorado saliendo (`Bono_Papel`, con
   el texto «BONO +20 %» y un código de barras hecho con barras finas).
6. **Caja registradora / cajón de efectivo** (`Caja_Efectivo`) abierto, con billetes (planos verdes y
   morados) y monedas (cilindros dorados).
7. **Recibos** (`Recibo_1`, `Recibo_2`): tiras de papel blanco de unos 6 × 15 cm sobre el mostrador, con
   líneas grises y un código de barras negro. Uno está bajo el haz del escáner.
8. **Estanterías** (`Estante_`) en la pared izquierda: dos muebles altos de madera reciclada con 4
   niveles. Llevan productos de mercado que se pueden cambiar con bonos (arroz, aceite y enlatados como cajas
   y cilindros de colores) y una sección de **productos hechos con plástico reciclado** (maceteros, una
   banca pequeña, bolsas reutilizables).
9. **Exhibidor de botellas** (`Estante_Botellas`) en la pared del fondo, a la izquierda: una vitrina con
   botellas PET, HDPE y PP ordenadas por color, con etiquetas «PET», «HDPE» y «PP».
10. **Mapa de Cartagena** (`Pantalla_Mapa`) en la pared del fondo, a la derecha: un panel con una silueta
    simple de la costa, 6 puntos verdes (puntos de canje) y 5 dorados (comercios aliados).
11. **Tablero «Cómo funciona»** en la pared izquierda, arriba: tres íconos en fila (botella → recibo →
    billete) con flechas.
12. **Personajes low-poly** estilo maniquí, sin rostro, hechos con cápsulas y esferas:
    - `Cajera_` detrás del mostrador, con camiseta verde marca y gorra con la P.
    - `Cliente_` frente al mostrador, sosteniendo un recibo en la mano extendida.
13. **Detalles:** una planta en un macetero hecho de botellas, un tapete en la entrada con la P, una
    caneca pequeña de Plastesoro en una esquina (un cilindro verde con tapa azul), cables ordenados y una
    lámpara colgante sobre el mostrador.

## Luces y render

- Luz de área cálida sobre el mostrador, luz de relleno fría desde el frente y emisión del letrero.
- Cámara ortográfica isométrica que encuadre todo el cuarto, igual que la vista del laboratorio.
- Render en EEVEE de 1600 × 1200 a `vista_previa_canje.png`.

## Exportación

- Antes de exportar, aplica todos los modificadores y une las piezas pequeñas por objeto lógico. No unas
  todo en un solo mesh: necesito animar por separado el haz del escáner, el bono que sale, el cajón y la
  pantalla.
- Exporta `punto_canje.glb` con **Draco**, solo la colección de la escena (sin luces ni cámara).

Devuelve solo el script completo, con comentarios en español.
