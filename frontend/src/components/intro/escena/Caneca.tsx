"use client";
/* eslint-disable react-hooks/immutability -- materiales, cámara y animación de three.js se mutan en useFrame */
// La caneca de Blender (GLB con AO horneada y Draco). Controla:
// - la cámara y la pose según el scroll (con amortiguación para que todo se sienta suave),
// - la animación de Blender (botella, tambor, clasificador, puerta y cajón) avanzando con el scroll,
// - el modo rayos X: la carcasa se vuelve vidrio y aparecen sus contornos para ver el interior,
// - los marcadores de las partes y la línea guía hacia la ficha (DOM, proyectados cada frame).
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { escalon, limitar, type EstadoIntro } from "../estado";
import { PARTES } from "../datos";
import { poseActual, POSE_INICIAL, type Pose, type V3 } from "./poses";
import Flujo from "./Flujo";

export const MODELO = "/modelos/caneca.glb";
export const DRACO = "/draco/";

// Piezas de la carcasa que se vuelven vidrio en rayos X (la puerta trasera no: se abre).
const EXTERIOR = /^(Cuerpo_|Carcasa_|Labio_|Zocalo_|Logo_|Pantalla_|Impresora_|Boca_|LED_Escaneo|Camara_|Panel_Sensores)/;

/** Punto de cada parte en coordenadas de la caneca (glTF: Y arriba, frente hacia +Z). */
export const PINES: Record<(typeof PARTES)[number]["id"], V3> = {
  solar: [0.0, 1.66, 0.05],
  pantalla: [0.12, 1.32, 0.345],
  boca: [0.165, 1.0, 0.3],
  lockers: [0.24, 0.72, 0.0],
  puerta: [0.15, 0.95, -0.34],
};

export type Interfaz = {
  pines: (HTMLElement | null)[];
  guia: SVGPathElement | null;
};

function sombraHorneada() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(10,35,24,0.55)");
  g.addColorStop(0.45, "rgba(10,35,24,0.22)");
  g.addColorStop(1, "rgba(10,35,24,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Prepara el modelo una sola vez por escena (useGLTF la comparte entre montajes, y en desarrollo
// React ejecuta useMemo dos veces): clona los materiales de la carcasa y añade los contornos.
const preparados = new WeakMap<THREE.Object3D, { vidrios: THREE.MeshStandardMaterial[]; contornos: THREE.LineBasicMaterial }>();
export function prepararModelo(scene: THREE.Object3D) {
  const previo = preparados.get(scene);
  if (previo) return previo;
  const vidrios: THREE.MeshStandardMaterial[] = [];
  const contornos = new THREE.LineBasicMaterial({ color: "#8fd65c", transparent: true, opacity: 0, depthWrite: false });
  const clones = new Map<THREE.Material, THREE.Material>();
  const pendientes: THREE.Mesh[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat.aoMap) mat.aoMapIntensity = 1;
    let p: THREE.Object3D | null = m;
    let exterior = false;
    while (p) {
      if (EXTERIOR.test(p.name)) {
        exterior = true;
        break;
      }
      p = p.parent;
    }
    if (!exterior) return;
    const clonar = (x: THREE.Material) => {
      if (!clones.has(x)) {
        const c = x.clone() as THREE.MeshStandardMaterial;
        c.userData.opacidad = c.opacity;
        vidrios.push(c);
        clones.set(x, c);
      }
      return clones.get(x)!;
    };
    m.material = Array.isArray(m.material) ? m.material.map(clonar) : clonar(m.material);
    pendientes.push(m);
  });
  // contornos solo de las piezas grandes (lo demás sería ruido visual)
  for (const m of pendientes) {
    if (!/^(Cuerpo_|Carcasa_|Labio_|Zocalo_|Boca_Marco|Pantalla_Bisel)/.test(m.name)) continue;
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 28), contornos);
    l.raycast = () => {};
    l.renderOrder = 5;
    m.add(l);
  }
  const r = { vidrios, contornos };
  preparados.set(scene, r);
  return r;
}

export default function Caneca({ estado, ui }: { estado: RefObject<EstadoIntro>; ui: RefObject<Interfaz> }) {
  const { scene, animations } = useGLTF(MODELO, DRACO);
  const grupo = useRef<THREE.Group>(null);
  const camara = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const actual = useRef<Pose>(structuredClone(POSE_INICIAL));
  const mira = useMemo(() => new THREE.Vector3(...POSE_INICIAL.mira), []);
  const punto = useMemo(() => new THREE.Vector3(), []);

  // ------------------------------------------------ materiales: vidrio para la carcasa + contornos
  const { vidrios, contornos } = useMemo(() => prepararModelo(scene), [scene]);

  // ------------------------------------------------ animación de Blender guiada por el scroll
  const mezclador = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const acciones = useMemo(
    () =>
      animations.map((clip) => {
        const a = mezclador.clipAction(clip);
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
        a.play();
        a.paused = true;
        return a;
      }),
    [animations, mezclador],
  );
  useEffect(() => () => void mezclador.stopAllAction(), [mezclador]);

  const sombra = useMemo(() => sombraHorneada(), []);
  const colorClaro = useMemo(() => new THREE.Color("#1f6b3a"), []);
  const colorOscuro = useMemo(() => new THREE.Color("#a6ea74"), []);
  const ultimoT = useRef(-1);

  useFrame((st, dt) => {
    const e = estado.current;
    const g = grupo.current;
    if (!e || !g) return;
    const obj = poseActual(e);
    const c = actual.current;
    const d = Math.min(dt, 0.05);
    const am = (x: number, y: number, l: number) => THREE.MathUtils.damp(x, y, l, d);
    for (let k = 0; k < 3; k++) {
      c.m[k] = am(c.m[k], obj.m[k], 3.4);
      c.cam[k] = am(c.cam[k], obj.cam[k], 2.8);
      c.mira[k] = am(c.mira[k], obj.mira[k], 2.8);
    }
    c.ry = am(c.ry, obj.ry, 3.4);
    c.rayos = am(c.rayos, obj.rayos, 4);
    c.t = am(c.t, obj.t, 6);

    // la caneca respira en la portada y en "quién gana"; quieta mientras se explica
    const tiempo = st.clock.elapsedTime;
    const libre = 1 - escalon(1.5, 2.1, e.cap) * (1 - escalon(3.7, 4.2, e.cap));
    g.position.set(c.m[0], c.m[1] + Math.sin(tiempo * 0.9) * 0.01 * libre, c.m[2]);
    g.rotation.y = c.ry + (Math.sin(tiempo * 0.25) * 0.06 + e.px * 0.1) * libre;

    // Encuadre responsivo: con poco ancho (móvil en vertical) la cámara se aleja, centra la
    // caneca y baja el punto de mira para que el modelo quede por encima de la ficha de texto.
    // En escritorio el factor es 0 y se usan las poses tal cual.
    const aspecto = st.size.width / Math.max(1, st.size.height);
    const estrecho = limitar((1.15 - aspecto) / 0.65);
    const escala = 1 + estrecho * 0.6;
    const distBase = Math.hypot(c.cam[0] - c.mira[0], c.cam[1] - c.mira[1], c.cam[2] - c.mira[2]);
    const altoVisible = 2 * distBase * Math.tan((camara.fov * Math.PI) / 360);
    const enFinal = e.cap > 4.9;
    const centrar = !enFinal && (e.cap < 1.05 || e.cap > 1.6) ? estrecho * 0.85 : 0;
    const tx = c.mira[0] * (1 - centrar);
    const ty = c.mira[1] - (enFinal ? 0 : altoVisible * 0.22 * estrecho);

    camara.position.set(
      tx + (c.cam[0] - c.mira[0]) * escala + e.px * 0.07,
      ty + (c.cam[1] - c.mira[1]) * escala - e.py * 0.045,
      c.mira[2] + (c.cam[2] - c.mira[2]) * escala,
    );
    mira.set(tx, ty, c.mira[2]);
    camara.lookAt(mira);

    // rayos X
    const rx = c.rayos;
    const transparente = rx > 0.01;
    for (const m of vidrios) {
      m.transparent = transparente || m.userData.opacidad < 1;
      m.opacity = m.userData.opacidad * (1 - rx * 0.86);
      m.depthWrite = !transparente;
    }
    contornos.opacity = rx * 0.55;
    contornos.color.copy(colorClaro).lerp(colorOscuro, e.oscuro);

    // animación: solo se recalcula si cambió el fotograma
    if (Math.abs(c.t - ultimoT.current) > 1e-4) {
      for (const a of acciones) a.time = Math.min(c.t, a.getClip().duration);
      mezclador.update(0);
      ultimoT.current = c.t;
    }

    // marcadores de las partes y línea guía hacia la ficha
    const interfaz = ui.current;
    if (!interfaz) return;
    const { width, height } = st.size;
    const enPartes = e.cap > 1.6 && e.cap < 3.4;
    const activa = Math.round(limitar(e.parte) * (PARTES.length - 1));
    let ax = 0;
    let ay = 0;
    PARTES.forEach((p, k) => {
      const el = interfaz.pines[k];
      if (!el) return;
      if (!enPartes) return;
      punto.set(...PINES[p.id]);
      g.localToWorld(punto);
      punto.project(camara);
      const x = ((punto.x + 1) / 2) * width;
      const y = ((1 - punto.y) / 2) * height;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      if (k === activa) {
        ax = x;
        ay = y;
      }
    });
    const guia = interfaz.guia;
    if (guia && enPartes) {
      const fx = e.ancla.x;
      const fy = e.ancla.y;
      const codo = fx + (ax > fx ? 36 : -36);
      guia.setAttribute("d", `M${ax.toFixed(1)} ${ay.toFixed(1)} L${codo.toFixed(1)} ${fy.toFixed(1)} L${fx.toFixed(1)} ${fy.toFixed(1)}`);
    }
  });

  return (
    <group ref={grupo}>
      <primitive object={scene} />
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, 0]} renderOrder={1}>
        <planeGeometry args={[1.5, 1.5]} />
        <meshBasicMaterial map={sombra} transparent depthWrite={false} />
      </mesh>
      <Flujo estado={estado} />
    </group>
  );
}
useGLTF.preload(MODELO, DRACO);
