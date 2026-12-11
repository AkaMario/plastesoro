"use client";
// Botellas flotando en el mar: dos InstancedMesh (cuerpo y tapa), 2 draw calls en total.
// Siguen la misma ola que el shader del mar, se mecen y derivan despacio.
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { ventana, type EstadoIntro } from "../estado";
import { alturaOla } from "./olas";
import { RADIO_ISLA } from "./Mar";

const N = 26;

function perfilBotella() {
  // radio y altura de una botella PET de 600 ml (m), acostada sobre el eje Y
  const p: [number, number][] = [
    [0, 0], [0.027, 0], [0.032, 0.006], [0.033, 0.03], [0.03, 0.05], [0.033, 0.07], [0.033, 0.13],
    [0.03, 0.15], [0.02, 0.18], [0.013, 0.195], [0.013, 0.205], [0, 0.205],
  ];
  const g = new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), 20);
  g.translate(0, -0.1, 0);
  g.rotateZ(Math.PI / 2); // acostada
  return g;
}

function azar(i: number) {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export default function Botellas({ estado }: { estado: RefObject<EstadoIntro> }) {
  const cuerpo = useRef<THREE.InstancedMesh>(null);
  const tapa = useRef<THREE.InstancedMesh>(null);
  const geoCuerpo = useMemo(() => perfilBotella(), []);
  const geoTapa = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.015, 0.015, 0.018, 12);
    g.rotateZ(Math.PI / 2);
    g.translate(-0.114, 0, 0);
    return g;
  }, []);
  const matCuerpo = useMemo(
    () => new THREE.MeshPhysicalMaterial({ roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.78, depthWrite: false }),
    [],
  );
  const matTapa = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.45 }), []);

  const datos = useMemo(
    () =>
      Array.from({ length: N }, (_, i) => {
        // la mitad alrededor de la isla, la otra mitad hacia donde mira la cámara en "el problema"
        const enIsla = i % 2 === 0;
        const a = azar(i) * Math.PI * 2;
        const r = RADIO_ISLA + 0.35 + azar(i + 7) * 1.9;
        const x = enIsla ? Math.cos(a) * r : -2.3 + azar(i + 3) * 2.6;
        const z = enIsla ? Math.sin(a) * r : -1.2 + azar(i + 5) * 3.6;
        return {
          x, z,
          giro: azar(i + 9) * Math.PI * 2,
          deriva: (azar(i + 11) - 0.5) * 0.05,
          fase: azar(i + 13) * 10,
          escala: 1.0 + azar(i + 15) * 0.45,
        };
      }),
    [],
  );

  // colores por instancia: PET transparente, verde y ámbar; tapas azul, verde y blanca
  useLayoutEffect(() => {
    const cs = ["#e8f6fb", "#c9ecc0", "#f3e7cf", "#dff1f7"];
    const ts = ["#1d5fae", "#2f8a1f", "#f2f2f2", "#d23c2a"];
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      cuerpo.current?.setColorAt(i, c.set(cs[i % cs.length]));
      tapa.current?.setColorAt(i, c.set(ts[(i * 3) % ts.length]));
    }
    if (cuerpo.current?.instanceColor) cuerpo.current.instanceColor.needsUpdate = true;
    if (tapa.current?.instanceColor) tapa.current.instanceColor.needsUpdate = true;
  }, []);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const eu = useMemo(() => new THREE.Euler(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const s = useMemo(() => new THREE.Vector3(), []);

  useFrame((st) => {
    const e = estado.current;
    const a = cuerpo.current;
    const b = tapa.current;
    if (!e || !a || !b) return;
    const v = ventana(-1, 0, 1.35, 1.85, e.cap);
    a.visible = b.visible = v > 0.003;
    if (!a.visible) return;
    const t = st.clock.elapsedTime;
    const hundir = (1 - v) * -0.9;
    datos.forEach((d, i) => {
      const x = d.x + Math.sin(t * 0.07 + d.fase) * 0.25;
      const z = d.z + Math.cos(t * 0.05 + d.fase) * 0.2;
      const y = alturaOla(x, z, t);
      // inclinación según la pendiente de la ola
      const dx = (alturaOla(x + 0.05, z, t) - y) / 0.05;
      const dz = (alturaOla(x, z + 0.05, t) - y) / 0.05;
      eu.set(Math.atan(dz) * 0.8, d.giro + t * d.deriva, -Math.atan(dx) * 0.8);
      q.setFromEuler(eu);
      p.set(x, y + 0.012 + hundir, z);
      s.setScalar(d.escala);
      m.compose(p, q, s);
      a.setMatrixAt(i, m);
      b.setMatrixAt(i, m);
    });
    a.instanceMatrix.needsUpdate = true;
    b.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={cuerpo} args={[geoCuerpo, matCuerpo, N]} frustumCulled={false} />
      <instancedMesh ref={tapa} args={[geoTapa, matTapa, N]} frustumCulled={false} />
    </>
  );
}
