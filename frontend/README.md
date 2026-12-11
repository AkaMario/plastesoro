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
| `/app` | Zona del reciclador (provisional, la construye el equipo) |
| `/b2b` | Consola para empresas (provisional) |
| `/driver` | App del driver (provisional) |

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
