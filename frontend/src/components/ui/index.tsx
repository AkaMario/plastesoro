"use client";
// Kit de interfaz compartido por todas las zonas (reciclador, driver, Punto 2, empresa y admin).
import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, X, XCircle } from "lucide-react";
import type { Tono } from "@/lib/formato";
import { iniciales } from "@/lib/formato";
import { mensajeDe } from "@/lib/api";
import s from "./ui.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ Boton */
type Variante = "primario" | "acento" | "secundario" | "fantasma" | "peligro";
type BotonBase = { variante?: Variante; tamano?: "chico" | "normal" | "grande"; ancho?: boolean; cargando?: boolean; icono?: ReactNode };

export function Boton({ variante = "primario", tamano = "normal", ancho, cargando, icono, className, children, disabled, ...r }: BotonBase & ComponentProps<"button">) {
  return (
    <button className={claseBoton({ variante, tamano, ancho }, className)} disabled={disabled || cargando} {...r}>
      {cargando ? <span className={s.giro} aria-hidden /> : icono}
      {children}
    </button>
  );
}

export function BotonLink({ variante = "primario", tamano = "normal", ancho, icono, className, children, ...r }: BotonBase & ComponentProps<typeof Link>) {
  return (
    <Link className={claseBoton({ variante, tamano, ancho }, className)} {...r}>
      {icono}
      {children}
    </Link>
  );
}

function claseBoton({ variante, tamano, ancho }: BotonBase, extra?: string) {
  return cx(s.boton, variante !== "primario" && s[variante!], tamano === "chico" && s.chico, tamano === "grande" && s.grande, ancho && s.ancho, extra);
}

/* ------------------------------------------------------------------ Tarjeta */
export function Tarjeta({ titulo, accion, relleno = true, className, children, ...r }: { titulo?: ReactNode; accion?: ReactNode; relleno?: boolean } & ComponentProps<"section">) {
  return (
    <section className={cx(s.tarjeta, relleno && s.relleno, className)} {...r}>
      {(titulo || accion) && (
        <header className={s.tarjetaTitulo}>
          {typeof titulo === "string" ? <h2>{titulo}</h2> : titulo}
          {accion}
        </header>
      )}
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ Insignia */
export function Insignia({ tono = "neutro", punto, children, className }: { tono?: Tono; punto?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cx(s.insignia, tono !== "neutro" && s[`t-${tono}`], className)}>
      {punto && <span className={s.punto} />}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ Estados de carga */
export function Esqueleto({ alto = 16, ancho = "100%", radio, className }: { alto?: number | string; ancho?: number | string; radio?: number; className?: string }) {
  return <span className={cx(s.esqueleto, className)} style={{ height: alto, width: ancho, borderRadius: radio }} aria-hidden />;
}

export function Vacio({ icono, titulo, texto, children }: { icono?: ReactNode; titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <div className={s.vacio}>
      {icono && <span className={s.vacioIcono}>{icono}</span>}
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {children}
    </div>
  );
}

export function CajaError({ error, reintentar, titulo = "No pudimos cargar esto" }: { error: unknown; reintentar?: () => void; titulo?: string }) {
  if (!error) return null;
  return (
    <div className={s.error} role="alert">
      <AlertTriangle size={18} style={{ flex: "none", marginTop: 1 }} />
      <div>
        <strong>{titulo}</strong>
        {mensajeDe(error)}
      </div>
      {reintentar && (
        <button type="button" onClick={reintentar}>
          Reintentar
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Formularios */
export function Campo({ etiqueta, ayuda, error, children }: { etiqueta: string; ayuda?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <label className={s.campo}>
      <span>{etiqueta}</span>
      {children}
      {error ? <span className={s.ayudaError}>{error}</span> : ayuda ? <span className={s.ayuda}>{ayuda}</span> : null}
    </label>
  );
}

export function Entrada({ className, ...r }: ComponentProps<"input">) {
  return <input className={cx(s.entrada, className)} {...r} />;
}

export function Selector({ className, ...r }: ComponentProps<"select">) {
  return <select className={cx(s.entrada, className)} {...r} />;
}

export function Segmentos<T extends string>({ opciones, valor, onCambio, etiqueta }: { opciones: { valor: T; texto: ReactNode }[]; valor: T; onCambio: (v: T) => void; etiqueta: string }) {
  return (
    <div className={s.segmentos} role="group" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button key={o.valor} type="button" aria-pressed={o.valor === valor} onClick={() => onCambio(o.valor)}>
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Listas */
export function Lista({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx(s.lista, className)}>{children}</div>;
}

export function Fila({ icono, titulo, sub, derecha, href, onClick }: { icono?: ReactNode; titulo: ReactNode; sub?: ReactNode; derecha?: ReactNode; href?: string; onClick?: () => void }) {
  const cuerpo = (
    <>
      {icono && <span className={s.filaIcono}>{icono}</span>}
      <span className={s.filaCuerpo}>
        <strong>{titulo}</strong>
        {sub && <span>{sub}</span>}
      </span>
      {derecha && <span className={s.filaDerecha}>{derecha}</span>}
    </>
  );
  if (href)
    return (
      <Link href={href} className={s.fila}>
        {cuerpo}
      </Link>
    );
  if (onClick)
    return (
      <a href="#" className={s.fila} onClick={(e) => (e.preventDefault(), onClick())}>
        {cuerpo}
      </a>
    );
  return <div className={s.fila}>{cuerpo}</div>;
}

/* ------------------------------------------------------------------ Varios */
export function Avatar({ nombre, tamano = 36 }: { nombre: string | null | undefined; tamano?: number }) {
  return (
    <span className={s.avatar} style={{ width: tamano, height: tamano, fontSize: tamano * 0.38 }} aria-hidden>
      {iniciales(nombre)}
    </span>
  );
}

export function Progreso({ valor, color }: { valor: number; color?: string }) {
  return (
    <div className={s.progreso} role="progressbar" aria-valuenow={Math.round(valor * 100)} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ width: `${Math.max(0, Math.min(1, valor)) * 100}%`, background: color }} />
    </div>
  );
}

export function Cifra({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={cx(s.cifra, className)} style={style}>
      {children}
    </span>
  );
}

export function Encabezado({ titulo, sub, accion, volver }: { titulo: ReactNode; sub?: ReactNode; accion?: ReactNode; volver?: { href: string; texto: string } }) {
  return (
    <>
      {volver && (
        <Link href={volver.href} className={s.volver}>
          <ArrowLeft size={16} /> {volver.texto}
        </Link>
      )}
      <header className={s.encabezado}>
        <div>
          <h1>{titulo}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {accion}
      </header>
    </>
  );
}

/* ------------------------------------------------------------------ Hoja (modal) */
export function Hoja({ abierta, onCerrar, titulo, children }: { abierta: boolean; onCerrar: () => void; titulo: string; children: ReactNode }) {
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", tecla);
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = previo;
    };
  }, [abierta, onCerrar]);
  if (!abierta) return null;
  return createPortal(
    <div className={s.velo} onMouseDown={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className={s.hoja} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className={s.hojaCabeza}>
          <h2>{titulo}</h2>
          <button type="button" className={s.cerrar} onClick={onCerrar} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ Avisos (toast) */
type Aviso = { id: number; texto: string; tipo: "ok" | "error" };
const CtxAvisos = createContext<(texto: string, tipo?: Aviso["tipo"]) => void>(() => {});

export function ProveedorAvisos({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const montado = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const avisar = useCallback((texto: string, tipo: Aviso["tipo"] = "ok") => {
    const id = Date.now() + Math.random();
    setAvisos((a) => [...a.slice(-2), { id, texto, tipo }]);
    window.setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <CtxAvisos.Provider value={avisar}>
      {children}
      {montado &&
        createPortal(
          <div className={s.avisos} aria-live="polite">
            {avisos.map((a) => (
              <div key={a.id} className={cx(s.aviso, a.tipo === "error" && s.avisoError)}>
                {a.tipo === "ok" ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                {a.texto}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </CtxAvisos.Provider>
  );
}

export const useAviso = () => useContext(CtxAvisos);

/** Ejecuta una acción (POST/PATCH) con estado de envío y aviso de error. */
export function useAccion<A extends unknown[], R>(fn: (...a: A) => Promise<R>, { ok }: { ok?: string } = {}) {
  const avisar = useAviso();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ejecutar = useCallback(
    async (...a: A) => {
      setEnviando(true);
      setError(null);
      try {
        const r = await fn(...a);
        if (ok) avisar(ok);
        return r;
      } catch (e) {
        const m = mensajeDe(e);
        setError(m);
        avisar(m, "error");
        return undefined;
      } finally {
        setEnviando(false);
      }
    },
    [fn, ok, avisar],
  );
  return { ejecutar, enviando, error, limpiar: () => setError(null) };
}
