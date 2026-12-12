"use client";
// Sesión del frontend. Hoy (AUTH_ENABLED=false) se entra eligiendo un usuario del seed y se guarda
// su id en localStorage; el rol se lee de GET /users/:id. Con login encendido, aquí se fija el token
// de Supabase con fijarToken() y el usuario sale de GET /auth/me: el resto de la app no cambia.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { api } from "./api";
import type { Usuario } from "./tipos";

const LLAVE = "plastesoro.usuario";
const EVENTO = "plastesoro:sesion";

// El id guardado se lee como fuente externa: undefined en el servidor, null si no hay sesión.
function suscribir(f: () => void) {
  window.addEventListener("storage", f);
  window.addEventListener(EVENTO, f);
  return () => {
    window.removeEventListener("storage", f);
    window.removeEventListener(EVENTO, f);
  };
}
function guardar(id: string | null) {
  if (id) localStorage.setItem(LLAVE, id);
  else localStorage.removeItem(LLAVE);
  window.dispatchEvent(new Event(EVENTO));
}

type Sesion = {
  usuario: Usuario | null;
  listo: boolean;
  error: string | null;
  entrar: (id: string) => Promise<Usuario>;
  salir: () => void;
  refrescar: () => Promise<void>;
};

const Contexto = createContext<Sesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  const idGuardado = useSyncExternalStore(
    suscribir,
    () => localStorage.getItem(LLAVE),
    () => undefined,
  );
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [error, setError] = useState<{ id: string; mensaje: string } | null>(null);

  useEffect(() => {
    if (!idGuardado || usuario?.id === idGuardado) return;
    let vivo = true;
    api
      .get<Usuario>(`/users/${idGuardado}`)
      .then((u) => vivo && setUsuario(u))
      .catch((e: Error) => vivo && setError({ id: idGuardado, mensaje: e.message }));
    return () => {
      vivo = false;
    };
  }, [idGuardado, usuario?.id]);

  const actual = idGuardado && usuario?.id === idGuardado ? usuario : null;
  const fallo = idGuardado && error?.id === idGuardado ? error.mensaje : null;
  const listo = idGuardado === null || !!actual || !!fallo;

  const entrar = useCallback(async (id: string) => {
    const u = await api.get<Usuario>(`/users/${id}`);
    setUsuario(u);
    guardar(id);
    return u;
  }, []);

  const valor = useMemo<Sesion>(
    () => ({
      usuario: actual,
      listo,
      error: fallo,
      entrar,
      salir: () => {
        guardar(null);
        setUsuario(null);
      },
      refrescar: async () => {
        if (actual) setUsuario(await api.get<Usuario>(`/users/${actual.id}`));
      },
    }),
    [actual, listo, fallo, entrar],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion() {
  const s = useContext(Contexto);
  if (!s) throw new Error("useSesion debe usarse dentro de <ProveedorSesion>");
  return s;
}

/** Usuario ya garantizado por <Guardia>: úsalo dentro de una zona. */
export function useUsuario() {
  const { usuario } = useSesion();
  if (!usuario) throw new Error("useUsuario requiere sesión (envuelve la zona en <Guardia>)");
  return usuario;
}
