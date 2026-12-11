"use client";
/* eslint-disable react-hooks/immutability -- uniforms y posiciones que se actualizan en useFrame */
// Flujo de la botella dentro de la caneca: tubos de luz que se dibujan con el scroll del recorrido.
//   depósito: mano → boca → tambor → cámara → clasificador → locker PET (ramas a HDPE y PP)
//   recogida: lockers → puerta trasera → camión del driver
// Va en coordenadas locales de la caneca (hijo de su grupo). Se dibuja encima de todo (depthTest off),
// como un plano técnico sobre la carcasa en rayos X.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { escalon, ventana, type EstadoIntro } from "../estado";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const DEPOSITO = new THREE.CatmullRomCurve3(
  [v(0, 1.14, 0.95), v(0, 1.08, 0.62), v(0, 1.04, 0.4), v(0, 1.025, 0.24), v(0, 0.99, 0.1), v(0, 0.91, -0.02), v(0, 0.87, -0.08)],
  false,
  "centripetal",
);
const RAMA_HDPE = new THREE.CatmullRomCurve3([v(0, 0.91, -0.02), v(0.05, 0.8, -0.05), v(0.06, 0.7, -0.08)], false, "centripetal");
const RAMA_PP = new THREE.CatmullRomCurve3([v(0, 0.91, -0.02), v(-0.05, 0.75, -0.05), v(-0.07, 0.62, -0.07), v(-0.06, 0.53, -0.08)], false, "centripetal");
const RECOGIDA = new THREE.CatmullRomCurve3(
  [v(0, 0.7, -0.1), v(0, 0.72, -0.28), v(0, 0.74, -0.46), v(0, 0.62, -0.85), v(0, 0.32, -1.35), v(0, 0.12, -1.75)],
  false,
  "centripetal",
);

/** Puntos de interés del flujo, para la escena y los rótulos. */
export const HITOS = {
  boca: v(0, 1.04, 0.4),
  camara: v(0.165, 1.0, 0.3),
  clasificador: v(0, 0.89, -0.04),
  puerta: v(0, 0.74, -0.46),
};

const vertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const fragment = /* glsl */ `
uniform float uAvance;
uniform float uT;
uniform float uOpacidad;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float u = vUv.x;
  if (u > uAvance) discard;
  // núcleo brillante en el centro del tubo, bordes suaves
  float nucleo = 1.0;
  // pulsos que avanzan por el tubo
  float pulso = 0.55 + 0.45 * smoothstep(0.6, 1.0, sin((u * 26.0 - uT * 3.2)));
  // cabeza más brillante donde va el plástico
  float cabeza = smoothstep(uAvance - 0.07, uAvance, u) * step(uAvance, 0.995);
  float a = nucleo * (0.8 * pulso + cabeza * 1.4) * uOpacidad;
  gl_FragColor = vec4(uColor * (1.0 + cabeza * 1.5), a);
}
`;

function crearMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uAvance: { value: 0 },
      uT: { value: 0 },
      uOpacidad: { value: 0 },
      uColor: { value: new THREE.Color("#8fd65c") },
    },
  });
}

export default function Flujo({ estado }: { estado: RefObject<EstadoIntro> }) {
  // cada tramo: un núcleo brillante y un halo ancho y tenue
  const tubos = useMemo(
    () =>
      [DEPOSITO, RAMA_HDPE, RAMA_PP, RECOGIDA].flatMap((c, i) => {
        const largo = i === 0 || i === 3;
        return [0.012, 0.034].map((radio, capa) => ({
          tramo: i,
          halo: capa === 1,
          geo: new THREE.TubeGeometry(c, largo ? 120 : 40, largo ? radio : radio * 0.75, 8, false),
          mat: crearMaterial(),
        }));
      }),
    [],
  );
  const cabeza = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const matCabeza = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#d8ffb8", transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }),
    [],
  );
  const matHalo = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#8fd65c", transparent: true, opacity: 0.25, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }),
    [],
  );
  const grupo = useRef<THREE.Group>(null);

  useFrame((st) => {
    const e = estado.current;
    const g = grupo.current;
    if (!e || !g) return;
    const vis = ventana(2.55, 2.95, 3.55, 3.95, e.cap);
    g.visible = vis > 0.003;
    if (!g.visible) return;
    const r = e.recorrido;
    const t = st.clock.elapsedTime;
    // tramos del recorrido (iguales a los pasos de la página)
    const avDeposito = escalon(0.02, 0.2, r) * 0.38 + escalon(0.2, 0.36, r) * 0.17 + escalon(0.36, 0.56, r) * 0.45;
    const avRamas = escalon(0.48, 0.58, r);
    const avRecogida = escalon(0.6, 0.84, r);
    const avances = [avDeposito, avRamas, avRamas, avRecogida];
    // el color pasa de verde a dorado cuando se paga
    const oro = escalon(0.86, 0.96, r);
    tubos.forEach(({ mat, tramo, halo }) => {
      mat.uniforms.uAvance.value = avances[tramo];
      mat.uniforms.uT.value = t;
      mat.uniforms.uOpacidad.value = vis * (tramo === 1 || tramo === 2 ? 0.75 : 1) * (halo ? 0.16 : 1);
      (mat.uniforms.uColor.value as THREE.Color).setRGB(0.56 + oro * 0.4, 0.84 - oro * 0.06, 0.36 - oro * 0.1);
    });
    // la "botella" de luz va en la punta del tramo activo
    const activo = r < 0.58 ? DEPOSITO : RECOGIDA;
    const av = r < 0.58 ? avDeposito : avRecogida;
    const h = cabeza.current;
    const ha = halo.current;
    if (h && ha) {
      activo.getPointAt(Math.min(0.999, Math.max(0.001, av)), h.position);
      ha.position.copy(h.position);
      const latido = 1 + Math.sin(t * 6) * 0.15;
      ha.scale.setScalar(latido);
      const encendida = vis * (r < 0.86 ? 1 : 1 - escalon(0.86, 0.92, r));
      matCabeza.opacity = encendida;
      matHalo.opacity = encendida * 0.28;
    }
  });

  return (
    <group ref={grupo} renderOrder={20}>
      {tubos.map(({ geo, mat }, i) => (
        <mesh key={i} geometry={geo} material={mat} renderOrder={20} frustumCulled={false} />
      ))}
      <mesh ref={cabeza} material={matCabeza} renderOrder={21}>
        <sphereGeometry args={[0.018, 16, 12]} />
      </mesh>
      <mesh ref={halo} material={matHalo} renderOrder={21}>
        <sphereGeometry args={[0.05, 16, 12]} />
      </mesh>
    </group>
  );
}
