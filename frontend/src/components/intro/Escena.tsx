"use client";
/* eslint-disable react-hooks/immutability -- el estado compartido con la página es un objeto mutable a propósito (scroll → escena sin re-render) */
// Escena 3D fija detrás de la intro: la caneca (GLB horneado), el mar del Caribe y las botellas.
// Todo se mueve leyendo `estado` (lo escribe el scroll), sin re-renderizar React.
//
// Rendimiento:
// - un solo Canvas, sin sombras en tiempo real (sombra horneada + AO del modelo);
// - mar 100 % en la GPU (shader), botellas instanciadas (2 draw calls);
// - entorno de luz calculado una vez (frames=1), sin descargar HDRI;
// - resolución adaptativa: baja la densidad de píxeles si el equipo no alcanza 50 fps;
// - el render se detiene cuando la escena no se ve (capítulo final o pestaña oculta).
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { useEffect, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import type { EstadoIntro } from "./estado";
import Caneca, { type Interfaz } from "./escena/Caneca";
import Mar from "./escena/Mar";
import Botellas from "./escena/Botellas";
import { POSE_INICIAL } from "./escena/poses";

type Props = { estado: RefObject<EstadoIntro>; ui: RefObject<Interfaz> };

// Cuando la caneca ya salió de cuadro (cierre), se deja de renderizar hasta volver.
function Pausa({ estado }: { estado: RefObject<EstadoIntro> }) {
  const set = useThree((s) => s.setFrameloop);
  const dormido = useRef(false);
  useEffect(() => {
    const e = estado.current;
    if (!e) return;
    e.despertar = () => {
      if (!dormido.current) return;
      dormido.current = false;
      set("always");
    };
    return () => {
      e.despertar = undefined;
    };
  }, [estado, set]);
  // se duerme cuando lleva 2,5 s en el cierre (la caneca ya terminó de salir de cuadro)
  const enCierre = useRef(0);
  useFrame((_, dt) => {
    enCierre.current = (estado.current?.cap ?? 0) > 4.97 ? enCierre.current + dt : 0;
    if (!dormido.current && enCierre.current > 2.5) {
      dormido.current = true;
      set("demand");
    }
  });
  return null;
}

export default function Escena({ estado, ui }: Props) {
  const [dpr, setDpr] = useState(1.5);
  return (
    <Canvas
      dpr={dpr}
      camera={{ position: POSE_INICIAL.cam, fov: 32, near: 0.05, far: 80 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: THREE.AgXToneMapping, toneMappingExposure: 1.12 }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
      }}
    >
      <PerformanceMonitor onIncline={() => setDpr(Math.min(1.75, window.devicePixelRatio))} onDecline={() => setDpr(1)} flipflops={3} onFallback={() => setDpr(1)} />
      <hemisphereLight args={["#f4fbff", "#c9b892", 0.7]} />
      <directionalLight position={[-3, 4.5, -5]} intensity={1.4} color="#fff3dc" />
      <directionalLight position={[3, 3, 4]} intensity={1.0} color="#eef7ff" />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.2} position={[0, 4, 3]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={1.1} position={[-5, 2, 0]} rotation-y={Math.PI / 2} scale={[6, 2, 1]} color="#e9f5e1" />
        <Lightformer form="rect" intensity={1.0} position={[5, 2, -1]} rotation-y={-Math.PI / 2} scale={[6, 2, 1]} color="#dff1f2" />
        <Lightformer form="ring" intensity={1.2} position={[-2, 5, -6]} scale={3} color="#fff4dc" />
      </Environment>
      <Caneca estado={estado} ui={ui} />
      <Mar estado={estado} />
      <Botellas estado={estado} />
      <Pausa estado={estado} />
    </Canvas>
  );
}

export type { Interfaz };
