"use client";
// Intro de Plastesoro: un recorrido narrativo guiado por el scroll, con la caneca en 3D de fondo.
// 00 Inicio · 01 El problema · 02 La caneca · 03 El recorrido · 04 Quién gana · 05 Entra
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useProgress } from "@react-three/drei";
import Lenis from "lenis";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import Logo, { SimboloP } from "../marca/Logo";
import { CAPITULOS, GANADORES, PALETAS, PARTES, PASOS, PROBLEMAS, REPARTO, ROLES } from "./datos";
import { crearEstado, escalon, limitar, type EstadoIntro } from "./estado";
import type { Interfaz } from "./Escena";
import { LIMITES_PASOS } from "./escena/poses";
import s from "./intro.module.css";

const Escena = dynamic(() => import("./Escena"), { ssr: false });

// capítulos de fondo oscuro (el texto y los contornos 3D cambian de color)
const OSCUROS = [0, 0, 0, 1, 0, 1];

// ------------------------------------------------------------------ utilidades de color
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mezclarColor = (a: string, b: string, t: number) => {
  const [x, y] = [hex(a), hex(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
};

// ------------------------------------------------------------------ piezas pequeñas
// Línea de titular que sube desde una máscara.
function Linea({ children, d = 0 }: { children: ReactNode; d?: number }) {
  return (
    <span className={s.linea}>
      <span style={{ "--d": d } as React.CSSProperties}>{children}</span>
    </span>
  );
}

// Cifra que cuenta hasta su valor cuando entra en pantalla.
function Contador({ valor, formato = (n: number) => n.toLocaleString("es-CO") }: { valor: number; formato?: (n: number) => string }) {
  const ref = useRef<HTMLElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const paso = (t: number) => {
          const k = limitar((t - t0) / 1500);
          setN(Math.round(valor * (1 - Math.pow(1 - k, 4))));
          if (k < 1) raf = requestAnimationFrame(paso);
        };
        raf = requestAnimationFrame(paso);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [valor]);
  return <b ref={ref}>{formato(n)}</b>;
}

// Botón que sigue ligeramente al cursor.
function Magnetico({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const mover = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.22}px, ${(e.clientY - r.top - r.height / 2) * 0.32}px)`;
  };
  const soltar = () => {
    if (ref.current) ref.current.style.transform = "";
  };
  return (
    <button ref={ref} className={`${s.magnetico} ${className ?? ""}`} onPointerMove={mover} onPointerLeave={soltar} onClick={onClick}>
      {children}
    </button>
  );
}

// Lecturas tipo instrumento en la esquina inferior izquierda.
function Lecturas({ items, clave }: { items: [string, string][]; clave: string }) {
  return (
    <div className={s.lecturas} key={clave}>
      {items.map(([k, v], i) => (
        <div key={k} style={{ "--d": i } as React.CSSProperties}>
          <small>{k}</small>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ página
export default function Intro() {
  const router = useRouter();
  const estado = useRef<EstadoIntro>(crearEstado());
  const secciones = useRef<HTMLElement[]>([]);
  const medidas = useRef({ tops: [] as number[], alturas: [] as number[], vh: 1, max: 1 });
  const raiz = useRef<HTMLDivElement>(null);
  const lineaProgreso = useRef<HTMLElement>(null);
  const barraCarga = useRef<HTMLElement>(null);
  const ui = useRef<Interfaz>({ pines: [], guia: null });
  const ancla = useRef<HTMLElement>(null);
  const lenis = useRef<Lenis | null>(null);
  const discreto = useRef({ capitulo: 0, parte: 0, paso: 0 });
  const numCarga = useRef<HTMLElement>(null);

  const [listo, setListo] = useState(false);
  const [capitulo, setCapitulo] = useState(0);
  const [parte, setParte] = useState(0);
  const [paso, setPaso] = useState(0);
  const [empuje, setEmpuje] = useState(0);
  const [vistos, setVistos] = useState<boolean[]>([]);
  const [cortina, setCortina] = useState<{ x: number; y: number } | null>(null);
  const saliendo = useRef(false);
  const { progress } = useProgress();
  const progreso = useRef(0);
  useEffect(() => {
    progreso.current = progress;
  }, [progress]);

  // ---------------------------------------------------------------- precarga
  // dura al menos 1,8 s para que se vea la marca, y espera a que el modelo 3D termine de cargar
  useEffect(() => {
    const reducido = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const minimo = reducido ? 300 : 1800;
    const t0 = performance.now();
    let mostrado = 0;
    let raf = 0;
    const paso = (t: number) => {
      const tiempo = limitar((t - t0) / minimo);
      const real = progreso.current / 100;
      const meta = Math.min(tiempo, Math.max(real, tiempo * 0.9));
      mostrado += (meta - mostrado) * 0.12;
      if (tiempo >= 1 && real >= 1) mostrado = 1;
      if (barraCarga.current) barraCarga.current.style.transform = `scaleX(${mostrado})`;
      if (numCarga.current) numCarga.current.textContent = String(Math.round(mostrado * 100)).padStart(3, "0");
      if (mostrado >= 1) {
        setTimeout(() => {
          setListo(true);
        }, reducido ? 0 : 300);
        return;
      }
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = listo ? "" : "hidden";
    if (listo) lenis.current?.start();
    else lenis.current?.stop();
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [listo]);

  // scroll suave: Lenis interpola la rueda; el scroll nativo sigue disparando "scroll"
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const l = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
    l.stop();
    lenis.current = l;
    let raf = 0;
    const bucle = (t: number) => {
      l.raf(t);
      raf = requestAnimationFrame(bucle);
    };
    raf = requestAnimationFrame(bucle);
    return () => {
      cancelAnimationFrame(raf);
      l.destroy();
      lenis.current = null;
    };
  }, []);

  // ---------------------------------------------------------------- salir hacia la plataforma
  const entrar = useCallback(
    (href: string, x?: number, y?: number) => {
      if (saliendo.current) return;
      saliendo.current = true;
      setCortina({ x: x ?? innerWidth / 2, y: y ?? innerHeight / 2 });
      setTimeout(() => router.push(href), 1050);
    },
    [router],
  );
  const entrarDesde = (href: string) => (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    entrar(href, r.left + r.width / 2, r.top + r.height / 2);
  };

  // ---------------------------------------------------------------- medidas y scroll
  const medir = useCallback(() => {
    const vh = innerHeight;
    const tops = secciones.current.map((el) => el.offsetTop);
    const alturas = secciones.current.map((el) => el.offsetHeight);
    medidas.current = { tops, alturas, vh, max: Math.max(1, document.documentElement.scrollHeight - vh) };
  }, []);

  const alDesplazar = useCallback(() => {
    const { tops, alturas, vh, max } = medidas.current;
    if (!tops.length) return;
    const y = scrollY;
    const e = estado.current;

    // capítulo continuo: el cambio al siguiente ocurre en la última pantalla de cada sección
    let k = 0;
    tops.forEach((t, i) => {
      if (y >= t - 1) k = i;
    });
    const sig = tops[k + 1];
    const f = sig === undefined ? 0 : escalon(0, 1, (y - (sig - vh)) / vh);
    e.cap = k + f;
    e.parte = limitar((y - tops[2]) / Math.max(1, alturas[2] - vh));
    e.recorrido = limitar((y - tops[3]) / Math.max(1, alturas[3] - vh));
    if (e.cap < 4.97) e.despertar?.();

    // punto donde termina la línea guía de las partes (lectura antes de escribir estilos)
    const a = ancla.current;
    if (a && e.cap > 1.6 && e.cap < 3.4) {
      const r = a.getBoundingClientRect();
      e.ancla.x = r.left + r.width / 2;
      e.ancla.y = r.top + r.height / 2;
    }

    // colores del capítulo (también el horizonte del mar y los contornos 3D)
    const p0 = PALETAS[k];
    const p1 = PALETAS[Math.min(PALETAS.length - 1, k + 1)];
    const bg1 = mezclarColor(p0[0], p1[0], f);
    const el = raiz.current;
    if (el) {
      el.style.setProperty("--bg1", bg1);
      el.style.setProperty("--bg2", mezclarColor(p0[1], p1[1], f));
      el.style.setProperty("--acento", mezclarColor(p0[2], p1[2], f));
      el.style.setProperty("--tinta", mezclarColor(p0[3], p1[3], f));
    }
    const [r, g, b] = hex(bg1);
    e.fondo[0] = r / 255;
    e.fondo[1] = g / 255;
    e.fondo[2] = b / 255;
    e.oscuro = OSCUROS[k] + (OSCUROS[Math.min(5, k + 1)] - OSCUROS[k]) * f;
    if (lineaProgreso.current) lineaProgreso.current.style.transform = `scaleY(${limitar(y / max)})`;

    // estado de React solo cuando cambia algo discreto (no en cada píxel de scroll)
    let c = 0;
    tops.forEach((t, i) => {
      if (y + vh * 0.5 >= t) c = i;
    });
    const pa = Math.min(PARTES.length - 1, Math.round(e.parte * (PARTES.length - 1)));
    const ps = Math.max(0, LIMITES_PASOS.findIndex((l) => e.recorrido < l));
    const d = discreto.current;
    if (d.capitulo !== c) setCapitulo((d.capitulo = c));
    if (d.parte !== pa) setParte((d.parte = pa));
    if (d.paso !== ps) setPaso((d.paso = ps));
  }, []);

  useLayoutEffect(() => {
    medir();
    alDesplazar();
    const ro = new ResizeObserver(() => {
      medir();
      alDesplazar();
    });
    ro.observe(document.body);
    return () => ro.disconnect();
  }, [medir, alDesplazar]);

  // Al volver con el botón "atrás", el navegador puede restaurar la página desde su caché
  // (bfcache): se conserva el estado con la cortina de salida ya abierta, así que la pantalla
  // queda tapada y parece que no renderiza nada. Al reanudar se limpia la transición, se
  // recalculan las medidas y se despierta la escena 3D.
  useEffect(() => {
    const alVolver = (ev: PageTransitionEvent) => {
      if (!ev.persisted) return;
      saliendo.current = false;
      setCortina(null);
      setEmpuje(0);
      medir();
      alDesplazar();
      estado.current.despertar?.();
    };
    addEventListener("pageshow", alVolver);
    return () => removeEventListener("pageshow", alVolver);
  }, [medir, alDesplazar]);

  // Al salir se abre la cortina y se navega a /entrar. Cuando el usuario vuelve con "atrás",
  // Next reutiliza esta misma instancia (la página no se remonta), así que sin esto la cortina
  // seguiría cubriendo todo y la intro parecería un fondo vacío. Pasada la transición se
  // devuelve la página a su estado normal para que el regreso muestre la portada.
  useEffect(() => {
    if (!cortina) return;
    const t = setTimeout(() => {
      saliendo.current = false;
      setCortina(null);
      setEmpuje(0);
    }, 2400);
    return () => clearTimeout(t);
  }, [cortina]);

  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(alDesplazar);
    };
    const onMove = (ev: PointerEvent) => {
      estado.current.px = (ev.clientX / innerWidth - 0.5) * 2;
      estado.current.py = (ev.clientY / innerHeight - 0.5) * 2;
    };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("pointermove", onMove);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [alDesplazar]);

  // secciones que aparecen al entrar en pantalla
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return;
          const k = secciones.current.indexOf(e.target as HTMLElement);
          setVistos((v) => {
            if (v[k]) return v;
            const n = [...v];
            n[k] = true;
            return n;
          });
        }),
      { threshold: 0.15 },
    );
    secciones.current.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // ---------------------------------------------------------------- seguir bajando al final = entrar
  useEffect(() => {
    let acumulado = 0;
    let ultimo = 0;
    let yTactil: number | null = null;
    const alFinal = () => scrollY >= document.documentElement.scrollHeight - innerHeight - 4;
    const empujar = (dy: number) => {
      if (!alFinal() || dy <= 0) return;
      const ahora = performance.now();
      if (ahora - ultimo > 900) acumulado = 0;
      ultimo = ahora;
      acumulado += dy;
      const k = limitar(acumulado / 1000);
      setEmpuje(k);
      if (k >= 1) entrar("/entrar");
    };
    const rueda = (e: WheelEvent) => empujar(e.deltaY);
    const tIni = (e: TouchEvent) => {
      yTactil = e.touches[0].clientY;
    };
    const tMov = (e: TouchEvent) => {
      if (yTactil == null) return;
      const y = e.touches[0].clientY;
      empujar((yTactil - y) * 2);
      yTactil = y;
    };
    const relajar = setInterval(() => {
      if (performance.now() - ultimo > 900) setEmpuje((v) => (v > 0 ? Math.max(0, v - 0.08) : v));
    }, 60);
    addEventListener("wheel", rueda, { passive: true });
    addEventListener("touchstart", tIni, { passive: true });
    addEventListener("touchmove", tMov, { passive: true });
    return () => {
      removeEventListener("wheel", rueda);
      removeEventListener("touchstart", tIni);
      removeEventListener("touchmove", tMov);
      clearInterval(relajar);
    };
  }, [entrar]);

  const irA = (k: number) => {
    const top = medidas.current.tops[k] ?? 0;
    if (lenis.current) lenis.current.scrollTo(top, { duration: 1.8 });
    else scrollTo({ top, behavior: "smooth" });
  };

  // salta a una parte concreta dentro del capítulo 02
  const irAParte = (k: number) => {
    const { tops, alturas, vh } = medidas.current;
    if (!tops.length) return;
    const top = tops[2] + (k / (PARTES.length - 1)) * (alturas[2] - vh);
    if (lenis.current) lenis.current.scrollTo(top, { duration: 1.2 });
    else scrollTo({ top, behavior: "smooth" });
  };

  // lecturas de la esquina según el capítulo
  const pasoActual = PASOS[Math.max(0, paso)];
  const lecturas: [string, string][] = [
    [["ALTURA", "1,60 m"], ["LOCKERS", "3 por polímero"], ["ENERGÍA", "Solar"]],
    [["ORIGEN", "Playas · caños"], ["HOY", "Recogerlo no paga"]],
    [[...PARTES[parte].dato] as [string, string], ["PARTE", `${String(parte + 1).padStart(2, "0")} / 05`], ["VISTA", parte === 3 ? "Rayos X" : "Exterior"]],
    [["NODO", "CTG-BOC-01 · Bocagrande"], ["LOTE", pasoActual.estado], ["BILLETERA", pasoActual.billetera]],
    [["POR KG VALIDADO", "COP 2.400"], ["CIFRAS", "Supuestos por validar"]],
    [["CIUDAD", "Cartagena"], ["RETO", "Reciclo y gano"]],
  ][capitulo] as [string, string][];
  const R = 2 * Math.PI * 26;

  return (
    <div ref={raiz} data-cap={capitulo} className={`${s.intro} ${listo ? s.listo : s.cargando} ${cortina ? s.saliendo : ""}`}>
      <div className={s.fondo} />
      <div className={s.lienzo}>
        <Escena estado={estado} ui={ui} />
      </div>
      <div className={`${s.pines} ${capitulo === 2 ? s.pinesOn : ""}`} aria-hidden="true">
        <svg className={s.guia}>
          <path
            ref={(el) => {
              ui.current.guia = el;
            }}
            key={parte}
          />
        </svg>
        {PARTES.map((p, k) => (
          <div
            key={p.id}
            ref={(el) => {
              ui.current.pines[k] = el;
            }}
            className={`${s.pin} ${k === parte ? s.pinOn : ""}`}
          >
            <i />
          </div>
        ))}
      </div>

      {/* ------------------------------------------------ precarga */}
      <div className={s.precarga} aria-hidden={listo}>
        <div className={s.precargaMarca}>
          <SimboloP tamano={92} dibujar />
          <span className={s.precargaLetras}>
            {"lastesoro".split("").map((l, k) => (
              <span key={k} style={{ "--d": k } as React.CSSProperties}>
                {l}
              </span>
            ))}
          </span>
        </div>
        <p className={s.precargaLema}>Lo que el mar trae, Cartagena lo convierte en tesoro</p>
        <div className={s.precargaBarra}>
          <i ref={barraCarga} style={{ transform: "scaleX(0)" }} />
        </div>
        <small ref={numCarga}>000</small>
      </div>

      {/* ------------------------------------------------ cabecera */}
      <header className={s.cab}>
        <button className={s.marca} onClick={() => irA(0)} aria-label="Plastesoro, volver al inicio">
          <Logo tamano={26} />
        </button>
        <span className={s.capActual} key={capitulo}>
          <b>{String(capitulo).padStart(2, "0")}</b> {CAPITULOS[capitulo]}
        </span>
        <button className={s.saltar} onClick={() => irA(5)}>
          Entrar <ArrowRight size={15} />
        </button>
      </header>

      {/* ------------------------------------------------ índice lateral (derecha) */}
      <nav className={s.indice} aria-label="Capítulos">
        <div className={s.indiceLinea}>
          <i ref={lineaProgreso} style={{ transform: "scaleY(0)" }} />
        </div>
        {CAPITULOS.map((c, k) => (
          <button key={c} className={k === capitulo ? s.on : k < capitulo ? s.pasado : ""} onClick={() => irA(k)} title={c}>
            <em>{c}</em>
            <span>{String(k).padStart(2, "0")}</span>
          </button>
        ))}
      </nav>

      <Lecturas items={lecturas} clave={`${capitulo}-${capitulo === 2 ? parte : capitulo === 3 ? paso : 0}`} />
      <div className={s.desliza} aria-hidden="true">
        <span>
          <i />
        </span>
        Desliza
      </div>

      {/* ------------------------------------------------ 00 · portada */}
      <section ref={(el) => {
          if (el) secciones.current[0] = el;
        }} className={`${s.cap} ${s.portada} ${vistos[0] ? s.visto : ""}`}>
        <div className={s.texto}>
          <span className={`${s.etiqueta} ${s.revelar}`} style={{ "--d": 0 } as React.CSSProperties}>
            <i /> Reto 2 · Reciclo y gano · Cartagena
          </span>
          <h1 className={s.titular}>
            <Linea d={1}>Lo que el mar trae,</Linea>
            <Linea d={2}>Cartagena lo convierte</Linea>
            <Linea d={3}>
              en <em>tesoro.</em>
            </Linea>
          </h1>
          <p className={`${s.entradilla} ${s.revelar}`} style={{ "--d": 5 } as React.CSSProperties}>
            Canecas inteligentes en playas, caños y zonas turísticas que reciben el plástico, lo validan con visión artificial, lo hacen trazable para
            la industria y le pagan a quien lo recoge.
          </p>
          <div className={`${s.acciones} ${s.revelar}`} style={{ "--d": 6 } as React.CSSProperties}>
            <Magnetico className={s.btnOscuro} onClick={() => irA(1)}>
              Descubrir cómo funciona <ArrowDown size={16} />
            </Magnetico>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ 01 · el problema */}
      <section ref={(el) => {
          if (el) secciones.current[1] = el;
        }} className={`${s.cap} ${s.largo} ${vistos[1] ? s.visto : ""}`}>
        <div className={s.fijo}>
          <div className={s.texto}>
            <span className={s.num}>01 · El problema</span>
            <h2 className={s.titularM}>
              <Linea d={1}>Recoger plástico</Linea>
              <Linea d={2}>en la playa</Linea>
              <Linea d={3}>
                <em>no paga.</em>
              </Linea>
            </h2>
            <ol className={s.problemas}>
              {PROBLEMAS.map((p, k) => (
                <li key={p.t} className={s.revelar} style={{ "--d": 4 + k } as React.CSSProperties}>
                  <span>{String(k + 1).padStart(2, "0")}</span>
                  <div>
                    <b>{p.t}</b>
                    <p>{p.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ 02 · la caneca */}
      <section ref={(el) => {
          if (el) secciones.current[2] = el;
        }} className={`${s.cap} ${s.caneca} ${vistos[2] ? s.visto : ""}`}>
        <div className={s.fijo}>
          <div className={s.texto}>
            <span className={s.num}>02 · La caneca</span>
            <h2 className={s.titularS}>
              <Linea d={1}>
                Una caneca que <em>ve,</em> valida y paga.
              </Linea>
            </h2>
            <div className={s.ficha} key={parte}>
              <div className={s.fichaCab}>
                <span className={s.fichaNum}>{String(parte + 1).padStart(2, "0")}</span>
                <b>
                  {PARTES[parte].t}
                  <i ref={ancla} className={s.ancla} />
                </b>
              </div>
              <p>{PARTES[parte].d}</p>
              <dl className={s.specs}>
                {PARTES[parte].specs.map(([k, v], i) => (
                  <div key={k} style={{ "--d": i } as React.CSSProperties}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <ol className={s.riel} aria-label="Partes de la caneca">
            {PARTES.map((p, k) => (
              <li key={p.id} className={`${k === parte ? s.activa : ""} ${k < parte ? s.hecha : ""}`}>
                <button onClick={() => irAParte(k)}>
                  <i />
                  <span>{p.t}</span>
                </button>
              </li>
            ))}
          </ol>
          <small className={s.notaFicha}>Ficha del prototipo · valores de diseño por validar</small>
        </div>
      </section>

      {/* ------------------------------------------------ 03 · el recorrido */}
      <section ref={(el) => {
          if (el) secciones.current[3] = el;
        }} className={`${s.cap} ${s.recorrido} ${vistos[3] ? s.visto : ""}`}>
        <div className={s.fijo}>
          <div className={s.texto}>
            <span className={s.num}>03 · El recorrido</span>
            <h2 className={s.titularM}>
              <Linea d={1}>Del envase</Linea>
              <Linea d={2}>
                <em>al pago.</em>
              </Linea>
            </h2>
            <div className={s.pasoGrande} key={paso}>
              <span>{String(paso + 1).padStart(2, "0")}</span>
              <div>
                <b>{pasoActual.t}</b>
                <p>{pasoActual.d}</p>
              </div>
            </div>
          </div>
          <div className={s.ticket} aria-label="Lote de ejemplo">
            <div className={s.ticketCab}>
              <span>LOTE · CTG-BOC-01</span>
              <i className={paso === 4 ? s.pagado : ""} />
            </div>
            <dl>
              <div>
                <dt>Estado</dt>
                <dd key={pasoActual.estado}>{pasoActual.estado}</dd>
              </div>
              <div>
                <dt>Billetera</dt>
                <dd key={pasoActual.billetera}>{pasoActual.billetera}</dd>
              </div>
              <div>
                <dt>Polímero</dt>
                <dd>{paso >= 2 ? "PET · locker 1" : paso >= 1 ? "PET · validado" : "—"}</dd>
              </div>
              <div>
                <dt>Ganas</dt>
                <dd className={s.ganas}>{paso >= 4 ? "COP 900 / kg" : "pendiente"}</dd>
              </div>
            </dl>
          </div>
          <ol className={s.estados} aria-label="Estado del lote">
            {PASOS.map((p, k) => (
              <li key={p.t} className={`${k === paso ? s.activa : ""} ${k < paso ? s.hecha : ""}`}>
                <i />
                <span>{p.t}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------ 04 · quién gana */}
      <section ref={(el) => {
          if (el) secciones.current[4] = el;
        }} className={`${s.cap} ${vistos[4] ? s.visto : ""}`}>
        <div className={`${s.texto} ${s.derecha}`}>
          <span className={s.num}>04 · Quién gana</span>
          <h2 className={s.titularM}>
            <Linea d={1}>Cada kilo</Linea>
            <Linea d={2}>
              le paga a <em>todos.</em>
            </Linea>
          </h2>
          <div className={s.ganadores}>
            {GANADORES.map((g, k) => (
              <div key={g.t} className={s.revelar} style={{ "--d": 3 + k } as React.CSSProperties}>
                <small>{g.t}</small>
                <Contador valor={g.cifra} />
                <em>{g.unidad}</em>
                <p>{g.d}</p>
              </div>
            ))}
          </div>
          <div className={`${s.reparto} ${s.revelar}`} style={{ "--d": 6 } as React.CSSProperties}>
            <div className={s.repartoCab}>
              <span>Así se reparten COP 2.400 por kg validado</span>
            </div>
            <div className={s.repartoBarra}>
              {REPARTO.map((r, k) => (
                <i key={r.t} title={`${r.t}: COP ${r.v}`} style={{ flexGrow: r.v, background: r.c, "--d": k } as React.CSSProperties} />
              ))}
            </div>
            <ul>
              {REPARTO.map((r) => (
                <li key={r.t}>
                  <i style={{ background: r.c }} />
                  {r.t} <b>{r.v}</b>
                </li>
              ))}
            </ul>
          </div>
          <small className={`${s.nota} ${s.revelar}`} style={{ "--d": 7 } as React.CSSProperties}>
            Cifras del modelo de negocio: supuestos por validar con bodegas y transformadores locales.
          </small>
        </div>
      </section>

      {/* ------------------------------------------------ 05 · entra */}
      <section ref={(el) => {
          if (el) secciones.current[5] = el;
        }} className={`${s.cap} ${s.final} ${vistos[5] ? s.visto : ""}`}>
        <div className={`${s.texto} ${s.centro}`}>
          <Logo tamano={44} className={s.revelar} />
          <h2 className={s.titular}>
            <Linea d={1}>Empieza a convertir</Linea>
            <Linea d={2}>
              plástico en <em>tesoro.</em>
            </Linea>
          </h2>
          <div className={`${s.roles} ${s.revelar}`} style={{ "--d": 4 } as React.CSSProperties}>
            {ROLES.map((r) => (
              <button key={r.href} onClick={entrarDesde(r.href)}>
                <span>
                  <b>{r.t}</b>
                  <small>{r.d}</small>
                </span>
                <ArrowUpRight size={20} />
              </button>
            ))}
          </div>
          <div className={`${s.empuje} ${s.revelar}`} style={{ "--d": 5 } as React.CSSProperties}>
            <svg viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="30" r="26" className={s.pista} />
              <circle cx="30" cy="30" r="26" className={s.lleno} style={{ strokeDasharray: R, strokeDashoffset: R * (1 - empuje) }} />
            </svg>
            <ArrowDown size={16} />
            <span>{empuje > 0.02 ? "Sigue…" : "o sigue deslizando para entrar"}</span>
          </div>
        </div>
      </section>

      {cortina && <div className={s.cortina} style={{ "--cx": `${cortina.x}px`, "--cy": `${cortina.y}px` } as React.CSSProperties} />}
    </div>
  );
}
