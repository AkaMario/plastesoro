"use client";
/* eslint-disable react-hooks/immutability -- objetos de three.js se mutan en useFrame */
// Escenario 3D del recorrido: un solo Canvas con dos lugares que se alternan (la garita y el punto de
// canje). Ambos modelos se cargan una vez y se muestra solo el del paso actual.
// Rendimiento: el punto de canje trae la luz horneada en su textura y se pinta sin luces
// (MeshBasicMaterial); la garita usa su AO horneada. Sin sombras en tiempo real y dpr adaptativo.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Html, Lightformer, OrbitControls, PerformanceMonitor, useGLTF } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { DRACO, MODELO as MODELO_GARITA, prepararModelo } from "@/components/intro/escena/Caneca";
import { crearPlacas } from "./placas";
import { RECIBO_EJEMPLO, type Paso, type Vista } from "./historias";
import { cop } from "@/lib/formato";
import s from "./recorrido.module.css";

const MODELO_CANJE = "/modelos/punto_canje.glb";
const FPS = 24;
/** El piso del punto de canje queda en y = 0. */
const CANJE_Y = 0.534;

export type EstadoPaso = { paso: Paso; inicio: number };

type Encuadre = { cam: [number, number, number]; mira: [number, number, number] };
const VISTAS: Record<Vista, Encuadre> = {
  garitaLejos: { cam: [2.01, 1.8, 3.92], mira: [0.05, 0.82, 0] },
  garitaPantalla: { cam: [0.76, 1.53, 2.32], mira: [-0.02, 1.16, 0.2] },
  garitaBoca: { cam: [0.92, 1.25, 2.28], mira: [-0.02, 0.98, 0.2] },
  garitaRayos: { cam: [2.49, 1.4, 2.05], mira: [0.05, 0.8, 0.05] },
  garitaAtras: { cam: [2.6, 1.5, -3.5], mira: [0.25, 0.8, 0] },
  canjeLejos: { cam: [2.85, 2.75, 2.95], mira: [0, 0.38, 0] },
  canjeEntrada: { cam: [1.75, 1.45, 2.85], mira: [0.2, 0.38, 0.25] },
  canjeMostrador: { cam: [1.75, 1.45, 2.0], mira: [0.22, 0.3, 0.22] },
  canjeImpresora: { cam: [2.2, 1.25, 1.15], mira: [0.95, 0.42, -0.29] },
};

const suave = (k: number) => k * k * (3 - 2 * k);
/** Avance 0→1 del paso. `espera` (s) retrasa el inicio: la animación de la garita arranca cuando la
 *  cámara ya llegó a su encuadre, si no se pierde mientras la cámara viaja. */
const avance = (e: EstadoPaso, espera = 0) => {
  const t = (performance.now() - e.inicio) / 1000 - espera;
  return suave(Math.min(1, Math.max(0, t / Math.max(0.5, e.paso.dur - espera))));
};
const ESPERA_CAMARA = 1.3;

// ------------------------------------------------------------------------------------- cámara
// Al empezar cada paso la cámara viaja sola a su encuadre; al llegar (o si la persona arrastra) la
// toman los OrbitControls y se puede girar el modelo libremente hasta el paso siguiente.
function Camara({ estado }: { estado: RefObject<EstadoPaso> }) {
  const camara = useThree((st) => st.camera);
  const controles = useThree((st) => st.controls) as OrbitControlsImpl | null;
  const actual = useRef<Encuadre | null>(null);
  const lugar = useRef<string>("");
  const inicio = useRef(-1);
  const auto = useRef(true);
  const objetivo = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (!controles) return;
    const tomar = () => void (auto.current = false);
    controles.addEventListener("start", tomar);
    return () => controles.removeEventListener("start", tomar);
  }, [controles]);

  useFrame((st, dt) => {
    const e = estado.current;
    if (!e?.paso.vista) return;
    const obj = VISTAS[e.paso.vista];
    if (inicio.current !== e.inicio) {
      inicio.current = e.inicio;
      auto.current = true;
      // al cambiar de lugar se corta (no se vuela de la garita al local); dentro del lugar, sigue desde donde quedó
      if (!actual.current || lugar.current !== e.paso.lugar) {
        actual.current = structuredClone(obj);
        lugar.current = e.paso.lugar;
      } else if (controles) {
        actual.current.cam = camara.position.toArray() as Encuadre["cam"];
        actual.current.mira = controles.target.toArray() as Encuadre["mira"];
      }
    }
    if (!auto.current) return;
    const c = actual.current!;
    const d = Math.min(dt, 0.05);
    // con poco ancho la cámara se aleja para que quepa el modelo
    const aspecto = st.size.width / Math.max(1, st.size.height);
    const lejos = 1 + Math.max(0, (1.2 - aspecto) / 0.7) * 0.55;
    let resta = 0;
    for (let i = 0; i < 3; i++) {
      const meta = obj.mira[i] + (obj.cam[i] - obj.mira[i]) * lejos;
      c.cam[i] = THREE.MathUtils.damp(c.cam[i], meta, 2.6, d);
      c.mira[i] = THREE.MathUtils.damp(c.mira[i], obj.mira[i], 2.6, d);
      resta += Math.abs(c.cam[i] - meta) + Math.abs(c.mira[i] - obj.mira[i]);
    }
    camara.position.set(...c.cam);
    objetivo.set(...c.mira);
    if (controles) {
      controles.target.copy(objetivo);
      controles.update();
    } else camara.lookAt(objetivo);
    if (resta < 0.002) auto.current = false;
  });
  return null;
}

// ------------------------------------------------------------------------------------- garita
function Garita({ estado }: { estado: RefObject<EstadoPaso> }) {
  const { scene, animations } = useGLTF(MODELO_GARITA, DRACO);
  const grupo = useRef<THREE.Group>(null);
  const { vidrios, contornos } = useMemo(() => prepararModelo(scene), [scene]);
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
  const rayos = useRef(0);
  const ultimo = useRef(-1);

  useFrame((_, dt) => {
    const e = estado.current;
    const g = grupo.current;
    if (!e || !g) return;
    g.visible = e.paso.lugar === "garita";
    if (!g.visible || !e.paso.garita) return;
    const [fa, fb] = e.paso.garita.f;
    const t = (fa + (fb - fa) * avance(e, fa === fb ? 0 : ESPERA_CAMARA)) / FPS;
    if (Math.abs(t - ultimo.current) > 1e-4) {
      for (const a of acciones) a.time = Math.min(t, a.getClip().duration);
      mezclador.update(0);
      ultimo.current = t;
    }
    rayos.current = THREE.MathUtils.damp(rayos.current, e.paso.garita.rayos ?? 0, 4, Math.min(dt, 0.05));
    const rx = rayos.current;
    const transparente = rx > 0.01;
    for (const m of vidrios) {
      m.transparent = transparente || m.userData.opacidad < 1;
      m.opacity = m.userData.opacidad * (1 - rx * 0.86);
      m.depthWrite = !transparente;
    }
    contornos.opacity = rx * 0.55;
  });

  return (
    <group ref={grupo}>
      <primitive object={scene} />
      <Plataforma />
    </group>
  );
}

// Base de la garita: una placa de adoquín gris oscuro con borde verde, como si estuviera instalada en
// un andén, y una sombra de contacto suave. Reemplaza el disco claro de antes.
function Plataforma() {
  const textura = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    g.fillStyle = "#3b4440";
    g.fillRect(0, 0, 512, 512);
    const n = 8;
    const t = 512 / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = 66 + ((x * 7 + y * 13) % 5) * 4;
        g.fillStyle = `rgb(${v - 6},${v + 2},${v - 2})`;
        const dx = y % 2 ? t / 2 : 0;
        g.fillRect(x * t + dx + 3, y * t + 3, t - 6, t - 6);
        g.fillRect(x * t + dx - 512 + 3, y * t + 3, t - 6, t - 6);
      }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 8;
    return tex;
  }, []);
  return (
    <group>
      <mesh position={[0, -0.04, 0]} receiveShadow>
        <cylinderGeometry args={[0.78, 0.84, 0.08, 8]} />
        <meshStandardMaterial color="#1f6b43" roughness={0.8} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]}>
        <circleGeometry args={[0.7, 8]} />
        <meshStandardMaterial map={textura} roughness={0.95} />
      </mesh>
      <ContactShadows position={[0, 0.004, 0]} scale={1.6} blur={2.2} opacity={0.55} far={1.6} resolution={512} frames={1} />
    </group>
  );
}

// ------------------------------------------------------------------------------------- punto de canje
function PuntoCanje({ estado }: { estado: RefObject<EstadoPaso> }) {
  const { scene } = useGLTF(MODELO_CANJE, DRACO);
  const grupo = useRef<THREE.Group>(null);
  const gl = useThree((st) => st.gl);

  // materiales sin luces (la iluminación ya viene en la textura) y referencias a las piezas
  const piezas = useMemo(() => {
    const basicos = new Map<THREE.Material, THREE.MeshBasicMaterial>();
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const viejo = m.material as THREE.MeshStandardMaterial;
      if (!basicos.has(viejo)) {
        if (viejo.map) viejo.map.anisotropy = gl.capabilities.getMaxAnisotropy();
        const laser = m.name.startsWith("Anim_Laser");
        const nuevo = new THREE.MeshBasicMaterial({ map: viejo.map, color: viejo.map ? 0xffffff : viejo.color, toneMapped: false, side: THREE.DoubleSide });
        if (laser) nuevo.visible = false;
        basicos.set(viejo, nuevo);
      }
      m.material = basicos.get(viejo)!;
    });
    const buscar = (n: string) => scene.getObjectByName(n)!;
    // placas nítidas encima de lo que el modelo trae borroso (una sola vez por escena)
    if (!scene.getObjectByName("Placas")) {
      scene.add(crearPlacas(gl.capabilities.getMaxAnisotropy()));
      // el letrero y el mapa originales quedan tapados por sus placas
    }
    const cliente = buscar("Kiosco_Cliente");
    const recibo = buscar("Anim_Recibo");
    const bono = buscar("Anim_Bono");
    const mostrador = buscar("Ancla_Mostrador");
    return {
      cliente,
      piernaIzq: buscar("Kiosco_Cliente_PiernaIzq"),
      piernaDer: buscar("Kiosco_Cliente_PiernaDer"),
      brazo: buscar("Kiosco_Cliente_Brazo"),
      clienteFin: cliente.position.clone(),
      clienteInicio: cliente.position.clone().add(new THREE.Vector3(0.08, 0, 0.62)),
      recibo,
      reciboMano: recibo.position.clone(),
      reciboMostrador: mostrador.position.clone().add(new THREE.Vector3(-0.02, 0.004, 0.02)),
      bono,
      bonoFin: bono.position.clone(),
      monitor: buscar("Ancla_Monitor").position.clone(),
    };
  }, [scene, gl]);
  const fase = useRef(0);
  const ultimaPos = useMemo(() => new THREE.Vector3(), []);

  // láser del escáner: de la mano de la cajera al recibo
  const laser = useRef<THREE.Mesh>(null);
  const desde = useMemo(() => new THREE.Vector3(0.4, 0.43 - CANJE_Y, -0.14), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((st) => {
    const e = estado.current;
    const g = grupo.current;
    if (!e || !g) return;
    g.visible = e.paso.lugar === "canje";
    if (!g.visible) return;
    const k = avance(e);
    const c = e.paso.canje ?? { cliente: [1, 1] as [number, number] };
    // la persona camina de la puerta al mostrador: el paso avanza con la distancia recorrida, así las
    // piernas frenan cuando ella frena (sin patinar). Zancada ≈ 0,15 m.
    const ka = c.cliente[0] + (c.cliente[1] - c.cliente[0]) * k;
    piezas.cliente.position.lerpVectors(piezas.clienteInicio, piezas.clienteFin, ka);
    const recorrido = piezas.cliente.position.distanceTo(ultimaPos);
    ultimaPos.copy(piezas.cliente.position);
    if (recorrido < 0.05) fase.current += (recorrido / 0.15) * Math.PI;
    const caminando = ka > 0.001 && ka < 0.999;
    // amplitud: crece al arrancar y se apaga al llegar
    const amp = caminando ? Math.min(1, ka * 6, (1 - ka) * 5) : 0;
    const sw = Math.sin(fase.current);
    piezas.piernaIzq.rotation.x = sw * 0.42 * amp;
    piezas.piernaDer.rotation.x = -sw * 0.42 * amp;
    piezas.brazo.rotation.x = -sw * 0.35 * amp;
    piezas.cliente.position.y += Math.abs(Math.cos(fase.current)) * 0.008 * amp;
    piezas.cliente.rotation.z = sw * 0.025 * amp;
    piezas.cliente.rotation.x = -0.04 * amp;
    // el recibo pasa de la mano al mostrador
    if (c.recibo === "mostrador") piezas.recibo.position.lerpVectors(piezas.reciboMano, piezas.reciboMostrador, Math.min(1, k * 2));
    else piezas.recibo.position.copy(piezas.reciboMano);
    piezas.recibo.visible = !!c.recibo;
    // el bono sale de la impresora
    const kb = c.bono ? k : 0;
    piezas.bono.visible = kb > 0.02;
    piezas.bono.scale.setScalar(Math.max(0.001, kb));
    piezas.bono.position.copy(piezas.bonoFin).add(tmp.set(0, -0.05 * (1 - kb), 0));
    // láser intermitente mientras escanea
    const l = laser.current;
    if (l) {
      const encendido = !!c.laser && k > 0.35 && k < 0.95;
      l.visible = encendido && Math.sin(st.clock.elapsedTime * 40) > -0.4;
      if (encendido) {
        const hasta = piezas.recibo.position;
        l.position.copy(desde).lerp(hasta, 0.5);
        l.lookAt(tmp.copy(hasta).add(g.position));
        l.scale.set(1, 1, desde.distanceTo(hasta));
      }
    }
  });

  const paso = estado.current?.paso;
  return (
    <group ref={grupo} position={[0, CANJE_Y, 0]} visible={false}>
      <primitive object={scene} />
      <mesh ref={laser} visible={false}>
        <boxGeometry args={[0.012, 0.003, 1]} />
        <meshBasicMaterial color="#ff3b3b" toneMapped={false} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {paso?.capa === "cajero" && (
        <Html position={piezas.monitor.clone().add(new THREE.Vector3(0, 0.16, 0))} center zIndexRange={[20, 0]}>
          <div className={s.monitor}>
            <small>Cobrar recibos</small>
            <div className={s.monitorFila}>
              <code>{RECIBO_EJEMPLO.code}</code>
              <b>Válido</b>
              <strong>{cop(RECIBO_EJEMPLO.valor)}</strong>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

// ------------------------------------------------------------------------------------- lienzo
export default function Escena({ estado, activo, version }: { estado: RefObject<EstadoPaso>; activo: boolean; version: string }) {
  const [dpr, setDpr] = useState(1.5);
  return (
    <Canvas
      className={s.lienzo}
      data-version={version}
      frameloop={activo ? "always" : "never"}
      dpr={dpr}
      camera={{ position: [2, 2, 3.5], fov: 32, near: 0.05, far: 60 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1.12 }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
    >
      <PerformanceMonitor onIncline={() => setDpr(Math.min(1.75, window.devicePixelRatio))} onDecline={() => setDpr(1)} flipflops={3} onFallback={() => setDpr(1)} />
      <hemisphereLight args={["#f4fbff", "#c9b892", 0.7]} />
      <directionalLight position={[-3, 4.5, -5]} intensity={1.4} color="#fff3dc" />
      <directionalLight position={[3, 3, 4]} intensity={1.0} color="#eef7ff" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 4, 3]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={1.1} position={[-5, 2, 0]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} color="#e9f5e1" />
        <Lightformer form="rect" intensity={1.0} position={[5, 2, -1]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} color="#dff1f2" />
      </Environment>
      <OrbitControls makeDefault enablePan={false} enableDamping dampingFactor={0.08} minDistance={0.9} maxDistance={7} maxPolarAngle={Math.PI * 0.49} rotateSpeed={0.7} />
      <Camara estado={estado} />
      <Garita estado={estado} />
      <PuntoCanje estado={estado} />
    </Canvas>
  );
}

useGLTF.preload(MODELO_CANJE, DRACO);
