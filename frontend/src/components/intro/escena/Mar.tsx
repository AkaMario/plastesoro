"use client";
/* eslint-disable react-hooks/immutability -- uniforms y transformaciones de three.js se actualizan en useFrame */
// Mar Caribe con shader propio (todo en la GPU): olas, fresnel con el color del cielo, brillos del
// sol, aguas claras cerca de la isla, espuma en la orilla y horizonte que se funde con la página.
// También la isla de arena donde está la caneca en la portada.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { ventana, type EstadoIntro } from "../estado";
import { GLSL_OLAS } from "./olas";

const RADIO_ISLA = 1.05;

const vertex = /* glsl */ `
uniform float uT;
varying vec3 vMundo;
varying vec3 vNormal;
${GLSL_OLAS}
void main() {
  vec4 m = modelMatrix * vec4(position, 1.0);
  vec3 o = olas(m.xz, uT);
  // las olas se calman cerca de la orilla
  float orilla = smoothstep(${RADIO_ISLA.toFixed(2)}, ${(RADIO_ISLA + 0.9).toFixed(2)}, length(m.xz));
  m.y += o.x * mix(0.35, 1.0, orilla);
  vMundo = m.xyz;
  vNormal = normalize(vec3(-o.y, 1.0, -o.z));
  gl_Position = projectionMatrix * viewMatrix * m;
}
`;

const fragment = /* glsl */ `
uniform float uT;
uniform float uOpacidad;
uniform vec3 uFondo;
uniform vec3 uSol;
varying vec3 vMundo;
varying vec3 vNormal;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ruido(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec3 V = normalize(cameraPosition - vMundo);
  // micro-ondas para que el agua tenga textura
  vec2 q = vMundo.xz * 3.2;
  float n1 = ruido(q + vec2(uT * 0.35, uT * 0.2));
  float n2 = ruido(q * 2.3 - vec2(uT * 0.25, -uT * 0.3));
  vec3 N = normalize(vNormal + vec3((n1 - 0.5) * 0.18, 0.0, (n2 - 0.5) * 0.18));

  float d = length(vMundo.xz);
  // turquesa del Caribe: claro sobre la arena, profundo lejos
  vec3 claro = vec3(0.30, 0.80, 0.76);
  vec3 medio = vec3(0.04, 0.52, 0.58);
  vec3 hondo = vec3(0.01, 0.27, 0.38);
  float bajo = 1.0 - smoothstep(${RADIO_ISLA.toFixed(2)}, ${(RADIO_ISLA + 1.6).toFixed(2)}, d);
  vec3 agua = mix(mix(hondo, medio, smoothstep(9.0, 3.0, d)), claro, bajo);
  // cáusticas suaves en lo poco profundo
  float caus = pow(ruido(vMundo.xz * 6.0 + uT * 0.5) * ruido(vMundo.xz * 4.3 - uT * 0.4), 1.6);
  agua += caus * bajo * 0.35;

  // reflejo del cielo (fresnel) y brillo del sol
  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 cielo = mix(vec3(0.62, 0.84, 0.9), uFondo, 0.35);
  vec3 col = mix(agua, cielo, fres * 0.5);
  vec3 R = reflect(-V, N);
  float sol = pow(max(dot(R, uSol), 0.0), 380.0) * 2.4 + pow(max(dot(R, uSol), 0.0), 40.0) * 0.12;
  float chispa = step(0.93, ruido(vMundo.xz * 22.0 + uT * 1.2)) * pow(max(dot(R, uSol), 0.0), 8.0);
  col += vec3(1.0, 0.98, 0.9) * (sol + chispa * 0.9);

  // espuma en la orilla de la isla
  float borde = d - ${RADIO_ISLA.toFixed(2)} - 0.05 * sin(atan(vMundo.z, vMundo.x) * 7.0 + uT * 0.6);
  // la espuma solo en el borde del agua, no encima de la arena
  float espuma = smoothstep(0.14, 0.0, borde) * smoothstep(-0.06, 0.0, borde) * (0.55 + 0.45 * ruido(vMundo.xz * 9.0 + uT));
  espuma += smoothstep(0.03, 0.0, abs(borde - 0.26 - 0.05 * sin(uT * 0.9))) * 0.35 * ruido(vMundo.xz * 14.0 - uT);
  col = mix(col, vec3(0.97, 0.99, 0.98), clamp(espuma, 0.0, 1.0) * 0.85);

  // el horizonte se funde con el fondo de la página
  float dist = length(vMundo - cameraPosition);
  float niebla = smoothstep(9.0, 30.0, dist);
  col = mix(col, uFondo, niebla);
  gl_FragColor = vec4(col, uOpacidad * (1.0 - smoothstep(0.92, 1.0, niebla)));
  #include <colorspace_fragment>
}
`;

function perfilIsla() {
  // arena: una loma baja con orilla mojada
  const p: [number, number][] = [
    [0, 0.1], [0.45, 0.097], [0.75, 0.085], [RADIO_ISLA - 0.1, 0.05], [RADIO_ISLA, 0.012], [RADIO_ISLA + 0.2, -0.05], [RADIO_ISLA + 0.5, -0.2],
  ];
  const g = new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 96, 0, Math.PI * 2);
  // color por vértice: arena seca arriba, mojada en la orilla
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const seca = new THREE.Color("#ead9b4");
  const mojada = new THREE.Color("#b69b6c");
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    c.copy(seca).lerp(mojada, THREE.MathUtils.smoothstep(r, RADIO_ISLA - 0.25, RADIO_ISLA + 0.05));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

export default function Mar({ estado }: { estado: RefObject<EstadoIntro> }) {
  const grupo = useRef<THREE.Group>(null);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(70, 70, 220, 220);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const isla = useMemo(() => perfilIsla(), []);
  const matIsla = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, transparent: true, side: THREE.DoubleSide }), []);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        uniforms: {
          uT: { value: 0 },
          uOpacidad: { value: 1 },
          uFondo: { value: new THREE.Color() },
          uSol: { value: new THREE.Vector3(-0.35, 0.42, -0.84).normalize() },
        },
      }),
    [],
  );

  useFrame((st) => {
    const e = estado.current;
    const g = grupo.current;
    if (!e || !g) return;
    // el mar está en la portada y en "el problema"; luego baja y desaparece
    const v = ventana(-1, 0, 1.35, 1.95, e.cap);
    g.visible = v > 0.003;
    if (!g.visible) return;
    g.position.y = (1 - v) * -0.9;
    mat.uniforms.uT.value = st.clock.elapsedTime;
    mat.uniforms.uOpacidad.value = v;
    (mat.uniforms.uFondo.value as THREE.Color).setRGB(...e.fondo, THREE.SRGBColorSpace);
    matIsla.opacity = v;
  });

  return (
    <group ref={grupo}>
      <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={-1} />
      <mesh geometry={isla} material={matIsla} />
    </group>
  );
}

export { RADIO_ISLA };
