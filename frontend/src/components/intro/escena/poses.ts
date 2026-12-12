// Encuadres de cámara y estado de la caneca para cada capítulo. Coordenadas glTF (Y arriba, el
// frente de la caneca mira a +Z, la puerta trasera a -Z). Se mezclan según el scroll.
import { escalon, limitar, mezclar, type EstadoIntro } from "../estado";

export const FPS = 24;
export type V3 = [number, number, number];
export type Pose = {
  m: V3; // posición de la caneca
  ry: number; // giro de la caneca
  cam: V3;
  mira: V3;
  rayos: number; // 0 = carcasa sólida, 1 = carcasa de vidrio (rayos X)
  t: number; // segundo de la animación de Blender
};

const ISLA = 0.1; // altura de la arena

const P_INICIO: Pose = { m: [0, ISLA, 0], ry: -0.42, cam: [-1.55, 1.6, 5.7], mira: [-1.0, 0.8, 0], rayos: 0, t: 0 };
const P_PROBLEMA: Pose = { m: [0, ISLA, 0], ry: -0.42, cam: [-3.3, 0.62, 3.4], mira: [-2.55, 0.14, -0.4], rayos: 0, t: 0 };
export const P_PARTES: Pose[] = [
  { m: [0, 0, 0], ry: 0, cam: [1.7, 2.75, 3.0], mira: [-0.32, 1.3, 0], rayos: 0, t: 0 },
  { m: [0, 0, 0], ry: 0, cam: [0.95, 1.55, 2.35], mira: [-0.34, 1.18, 0.2], rayos: 0, t: 0 },
  { m: [0, 0, 0], ry: 0, cam: [1.0, 1.2, 2.25], mira: [-0.34, 0.95, 0.2], rayos: 0, t: 0 },
  { m: [0, 0, 0], ry: 0, cam: [2.85, 1.45, 2.05], mira: [-0.48, 0.76, 0], rayos: 1, t: 0 },
  { m: [0, 0, 0], ry: 0, cam: [2.2, 1.35, -2.75], mira: [0.5, 0.78, -0.05], rayos: 0, t: 130 / FPS },
];
const P_RECORRIDO_LADO: Pose = { m: [0, 0, 0], ry: 0, cam: [2.6, 1.32, 1.95], mira: [-0.42, 0.84, 0.15], rayos: 1, t: 0 };
const P_RECORRIDO_ATRAS: Pose = { m: [0, 0, 0], ry: 0, cam: [2.3, 1.3, -2.7], mira: [0.45, 0.76, 0.02], rayos: 1, t: 0 };
const P_GANAN: Pose = { m: [-0.8, 0, 0], ry: 0.55, cam: [0, 0.95, 3.5], mira: [-0.3, 0.78, 0], rayos: 0, t: 0 };
// al final la caneca baja y sale de cuadro: el cierre es solo la marca
const P_FINAL: Pose = { m: [0, -6.2, -1.5], ry: 0.9, cam: [0, 1.05, 4.2], mira: [0, 0.8, 0], rayos: 0, t: 0 };

export function mezclarPose(a: Pose, b: Pose, k: number): Pose {
  const v = (x: V3, y: V3): V3 => [mezclar(x[0], y[0], k), mezclar(x[1], y[1], k), mezclar(x[2], y[2], k)];
  return {
    m: v(a.m, b.m),
    ry: mezclar(a.ry, b.ry, k),
    cam: v(a.cam, b.cam),
    mira: v(a.mira, b.mira),
    rayos: mezclar(a.rayos, b.rayos, k),
    t: mezclar(a.t, b.t, k),
  };
}

// recorre una lista de poses deteniéndose un momento en cada una
function porTramos(lista: Pose[], u: number): Pose {
  const x = limitar(u) * (lista.length - 1);
  const i = Math.min(lista.length - 2, Math.floor(x));
  return mezclarPose(lista[i], lista[i + 1], escalon(0.2, 0.8, x - i));
}

/** Tramos del recorrido: [desde, hasta] de avance → fotogramas de la animación de Blender. */
export const TRAMOS_RECORRIDO: [number, number, number, number][] = [
  [0, 0.2, 1, 20], // escanea y la botella entra
  [0.2, 0.36, 20, 26], // la cámara valida
  [0.36, 0.58, 26, 72], // tambor, clasificador y cajón
  [0.58, 0.86, 72, 165], // driver: puerta y cajón afuera
  [0.86, 1, 165, 165], // pago
];
export const LIMITES_PASOS = TRAMOS_RECORRIDO.map((t) => t[1]);

function fotogramaRecorrido(r: number) {
  for (const [a, b, fa, fb] of TRAMOS_RECORRIDO) if (r <= b) return mezclar(fa, fb, limitar((r - a) / (b - a)));
  return 165;
}

function poseCapitulo(k: number, e: EstadoIntro): Pose {
  switch (k) {
    case 0:
      return P_INICIO;
    case 1:
      return P_PROBLEMA;
    case 2:
      return porTramos(P_PARTES, e.parte);
    case 3: {
      const r = e.recorrido;
      const p = mezclarPose(P_RECORRIDO_LADO, P_RECORRIDO_ATRAS, escalon(0.6, 0.8, r));
      return { ...p, t: fotogramaRecorrido(r) / FPS };
    }
    case 4:
      return P_GANAN;
    default:
      return P_FINAL;
  }
}

export function poseActual(e: EstadoIntro): Pose {
  const i = Math.floor(e.cap);
  const f = e.cap - i;
  const a = poseCapitulo(Math.min(5, i), e);
  if (f < 1e-4 || i >= 5) return a;
  return mezclarPose(a, poseCapitulo(i + 1, e), f);
}

export const POSE_INICIAL = P_INICIO;
