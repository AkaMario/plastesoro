"use client";
// Lectura de datos con caché en memoria y refresco periódico (el backend no tiene tiempo real:
// cada vista vuelve a consultar cada pocos segundos, como pide docs/FRONTEND.md).
// - `clave` null = no consultar todavía (p. ej. sin usuario).
// - Al volver a la pestaña se refresca.
// - `mutar(clave)` invalida desde cualquier parte (tras un POST).
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import { api } from "./api";

type Entrada = { datos?: unknown; error?: unknown; cargando: boolean; en?: number; vuelo?: Promise<void> };

const cache = new Map<string, Entrada>();
const oyentes = new Map<string, Set<() => void>>();

function avisar(clave: string) {
  oyentes.get(clave)?.forEach((f) => f());
}

function cargar(clave: string, buscar: () => Promise<unknown>) {
  const e = cache.get(clave) ?? { cargando: true };
  if (e.vuelo) return e.vuelo;
  e.cargando = true;
  e.vuelo = buscar()
    .then((d) => {
      e.datos = d;
      e.error = undefined;
    })
    .catch((err) => {
      e.error = err;
    })
    .finally(() => {
      e.cargando = false;
      e.en = Date.now();
      e.vuelo = undefined;
      cache.set(clave, { ...e });
      avisar(clave);
    });
  cache.set(clave, e);
  return e.vuelo;
}

const VACIA: Entrada = { cargando: true };

/** Invalida y vuelve a pedir todas las claves que empiezan por `prefijo` y tienen a alguien mirando. */
export function mutar(prefijo: string) {
  for (const clave of oyentes.keys()) {
    if (!clave.startsWith(prefijo)) continue;
    const e = cache.get(clave);
    if (e) cache.set(clave, { ...e, en: 0 });
    avisar(clave);
  }
}

export function useConsulta<T>(clave: string | null, opciones: { cadaMs?: number; buscar?: () => Promise<T> } = {}) {
  const { cadaMs } = opciones;
  const buscarRef = useRef(opciones.buscar);
  useEffect(() => {
    buscarRef.current = opciones.buscar;
  });

  const suscribir = useCallback(
    (f: () => void) => {
      if (!clave) return () => {};
      if (!oyentes.has(clave)) oyentes.set(clave, new Set());
      oyentes.get(clave)!.add(f);
      return () => {
        oyentes.get(clave)?.delete(f);
      };
    },
    [clave],
  );
  const entrada = useSyncExternalStore(
    suscribir,
    () => (clave ? (cache.get(clave) ?? VACIA) : VACIA),
    () => VACIA,
  );

  const recargar = useCallback(() => {
    if (!clave) return Promise.resolve();
    const buscar = buscarRef.current ?? (() => api.get<T>(clave));
    return cargar(clave, buscar);
  }, [clave]);

  // Primera carga y recarga cuando alguien invalida la clave (en = 0).
  useEffect(() => {
    if (!clave) return;
    const e = cache.get(clave);
    if (!e || (!e.vuelo && (e.en ?? 0) < Date.now() - 2000)) void recargar();
  }, [clave, entrada.en, recargar]);

  // Refresco periódico y al volver a la pestaña.
  useEffect(() => {
    if (!clave) return;
    const enFoco = () => document.visibilityState === "visible" && void recargar();
    document.addEventListener("visibilitychange", enFoco);
    const t = cadaMs ? window.setInterval(() => document.visibilityState === "visible" && void recargar(), cadaMs) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", enFoco);
      if (t) window.clearInterval(t);
    };
  }, [clave, cadaMs, recargar]);

  return {
    datos: entrada.datos as T | undefined,
    error: entrada.error,
    cargando: !!clave && entrada.cargando && entrada.datos === undefined,
    refrescando: entrada.cargando,
    recargar,
  };
}
