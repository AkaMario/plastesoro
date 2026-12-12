"use client";
// Recorrido: cuenta de forma visual qué pasa con un envase, paso a paso, en tres historias.
// El 3D muestra DÓNDE y CÓMO pasa cada paso; el enlace de cada paso abre el módulo real del rol,
// para probar que la plataforma lo hace de verdad. Teclado: ← → para moverse, espacio para pausar.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ExternalLink, Move3d, Pause, Play, RotateCcw } from "lucide-react";
import Logo from "@/components/marca/Logo";
import { HISTORIAS, pasosVisibles, type Eleccion } from "./historias";
import type { EstadoPaso } from "./Escena";
import Mapa from "./Mapa";
import { Capa, Panel } from "./Paneles";
import s from "./recorrido.module.css";

const Escena = dynamic(() => import("./Escena"), { ssr: false, loading: () => <div className={s.cargando}>Cargando el modelo 3D…</div> });

/** Segundos de lectura después de la animación, en reproducción automática. */
const LECTURA = 3.5;

export default function Recorrido() {
  const [h, setH] = useState(0);
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState<Eleccion>("CASH");
  const [auto, setAuto] = useState(false);
  const historia = HISTORIAS[h];
  const pasos = useMemo(() => pasosVisibles(historia, eleccion), [historia, eleccion]);
  const paso = pasos[Math.min(i, pasos.length - 1)];
  const estado = useRef<EstadoPaso>({ paso, inicio: 0 });

  // reinicia la animación del paso cada vez que cambia
  useEffect(() => {
    estado.current = { paso, inicio: performance.now() };
  }, [paso]);

  const ir = useCallback((n: number) => setI(() => Math.max(0, Math.min(pasos.length - 1, n))), [pasos.length]);
  const cambiarHistoria = (n: number) => {
    setH(n);
    setI(0);
  };

  // reproducción automática
  useEffect(() => {
    if (!auto) return;
    const t = window.setTimeout(() => {
      if (i < pasos.length - 1) ir(i + 1);
      else setAuto(false);
    }, (paso.dur + LECTURA) * 1000);
    return () => window.clearTimeout(t);
  }, [auto, i, paso, pasos.length, ir]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, button, a")) return;
      if (e.key === "ArrowRight") ir(i + 1);
      else if (e.key === "ArrowLeft") ir(i - 1);
      else if (e.key === " ") {
        e.preventDefault();
        setAuto((a) => !a);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [i, ir]);

  const elegir = (e: Eleccion) => {
    setEleccion(e);
    window.setTimeout(() => ir(i + 1), 450);
  };

  const en3D = paso.lugar === "garita" || paso.lugar === "canje";

  return (
    <main className={s.pagina}>
      <header className={s.barra}>
        <Link href="/" aria-label="Plastesoro, volver al inicio">
          <Logo tamano={28} className={s.logo} />
        </Link>
        <nav className={s.historias} aria-label="Historias">
          {HISTORIAS.map((x, n) => (
            <button key={x.id} type="button" aria-pressed={n === h} onClick={() => cambiarHistoria(n)}>
              <span>{n + 1}</span> {x.titulo}
            </button>
          ))}
        </nav>
        <Link href="/entrar" className={s.entrar}>
          Entrar a la plataforma <ArrowRight size={15} />
        </Link>
      </header>

      <section className={s.cuerpo}>
        <aside className={s.lado}>
          <p className={s.quien}>{historia.quien}</p>
          <ol className={s.pasos}>
            {pasos.map((p, n) => (
              <li key={p.id} data-activo={n === i || undefined} data-hecho={n < i || undefined}>
                <button type="button" onClick={() => ir(n)}>
                  <span>{String(n + 1).padStart(2, "0")}</span>
                  {p.titulo}
                </button>
              </li>
            ))}
          </ol>
        </aside>

        <div className={s.escenario} data-lugar={paso.lugar}>
          <div className={s.capa3D} data-oculto={!en3D || undefined}>
            <Escena estado={estado} activo={en3D} version={paso.id} />
            <span className={s.girar}>
              <Move3d size={15} /> Arrastra para girar · rueda para acercar
            </span>
          </div>
          {paso.lugar === "mapa" && paso.mapa && <Mapa key={paso.id} ruta={paso.mapa.ruta} dur={paso.dur} id={paso.id} />}
          {paso.lugar === "panel" && paso.panel && (
            <div key={paso.id} className={s.entrada}>
              <Panel panel={paso.panel} />
            </div>
          )}
          {en3D && paso.capa && paso.capa !== "cajero" && (
            <div key={`${paso.id}-${eleccion}`} className={s.capa} data-capa={paso.capa}>
              <Capa capa={paso.capa} eleccion={eleccion} onElegir={elegir} />
            </div>
          )}

          <div key={`ficha-${paso.id}`} className={s.ficha}>
            <small>
              {historia.titulo} · paso {i + 1} de {pasos.length}
            </small>
            <h1>{paso.titulo}</h1>
            <p>{paso.texto}</p>
            {paso.modulo && (
              <a href={paso.modulo.href} target="_blank" rel="noreferrer" className={s.modulo}>
                {paso.modulo.texto} <ExternalLink size={14} />
              </a>
            )}
            <div className={s.controles}>
              <button type="button" onClick={() => ir(i - 1)} disabled={i === 0} aria-label="Paso anterior">
                <ArrowLeft size={18} />
              </button>
              <button type="button" onClick={() => (i === pasos.length - 1 && !auto ? ir(0) : setAuto((a) => !a))} className={s.reproducir}>
                {i === pasos.length - 1 && !auto ? (
                  <>
                    <RotateCcw size={16} /> Repetir
                  </>
                ) : auto ? (
                  <>
                    <Pause size={16} /> Pausar
                  </>
                ) : (
                  <>
                    <Play size={16} /> Reproducir
                  </>
                )}
              </button>
              <button type="button" onClick={() => ir(i + 1)} disabled={i === pasos.length - 1} aria-label="Paso siguiente" className={s.siguiente}>
                Siguiente <ArrowRight size={18} />
              </button>
            </div>
            <div className={s.progreso}>
              <i style={{ width: `${((i + 1) / pasos.length) * 100}%` }} />
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
