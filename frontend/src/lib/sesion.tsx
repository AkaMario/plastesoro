"use client";
// Sesión del frontend. Dos modos:
//  · Login real (NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY definidas): correo y
//    contraseña de Supabase; el token va en Authorization y el perfil sale de GET /auth/me.
//  · Demo (sin esas variables): se elige un usuario del seed, su id queda en localStorage y el
//    perfil sale de GET /users/:id (solo sirve con AUTH_ENABLED=false en la API).
// El resto de la app solo ve { usuario, listo, entrar, salir }.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { api, fijarToken } from "./api";
import { LOGIN_REAL, cerrarSesionAuth, entrarConCorreo, sesionVigente } from "./auth";
import type { AuthMe, Usuario } from "./tipos";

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
  /** true con login de Supabase; false en modo demo. */
  loginReal: boolean;
  usuario: Usuario | null;
  listo: boolean;
  error: string | null;
  /** Modo demo: entrar como un usuario del seed. */
  entrar: (id: string) => Promise<Usuario>;
  /** Login real: correo y contraseña. */
  entrarConClave: (email: string, password: string) => Promise<Usuario>;
  salir: () => void;
  refrescar: () => Promise<void>;
};

const Contexto = createContext<Sesion | null>(null);

export function ProveedorSesion({ children }: { children: ReactNode }) {
  return LOGIN_REAL ? <SesionReal>{children}</SesionReal> : <SesionDemo>{children}</SesionDemo>;
}

/* ------------------------------------------------------------------ login real (Supabase) */
async function perfil(): Promise<Usuario> {
  const me = await api.get<AuthMe>("/auth/me");
  if (!me.authEnabled) throw new Error("La API tiene el login apagado (AUTH_ENABLED=false). Enciéndelo para usar cuentas reales.");
  if (!me.linked || !me.user) throw new Error("Tu cuenta existe pero no tiene un perfil de Plastesoro asignado. Pide a operación que la vincule.");
  return me.user;
}

function SesionReal({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [listo, setListo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const s = await sesionVigente();
    fijarToken(s?.access_token ?? null);
    if (!s) {
      setUsuario(null);
      return;
    }
    try {
      setUsuario(await perfil());
      setError(null);
    } catch (e) {
      setUsuario(null);
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    sesionVigente()
      .then(async (s) => {
        fijarToken(s?.access_token ?? null);
        if (!s || !vivo) return;
        try {
          const u = await perfil();
          if (vivo) setUsuario(u);
        } catch (e) {
          if (vivo) setError((e as Error).message);
        }
      })
      .finally(() => vivo && setListo(true));
    // Renueva el token antes de que venza (Supabase lo emite por 1 hora).
    const t = window.setInterval(async () => fijarToken((await sesionVigente())?.access_token ?? null), 60_000);
    return () => {
      vivo = false;
      window.clearInterval(t);
    };
  }, []);

  const entrarConClave = useCallback(async (email: string, password: string) => {
    const s = await entrarConCorreo(email, password);
    fijarToken(s.access_token);
    try {
      const u = await perfil();
      setUsuario(u);
      setError(null);
      return u;
    } catch (e) {
      cerrarSesionAuth();
      fijarToken(null);
      throw e;
    }
  }, []);

  const valor = useMemo<Sesion>(
    () => ({
      loginReal: true,
      usuario,
      listo,
      error,
      entrar: async () => {
        throw new Error("Con el login encendido se entra con correo y contraseña.");
      },
      entrarConClave,
      salir: () => {
        cerrarSesionAuth();
        fijarToken(null);
        setUsuario(null);
      },
      refrescar: cargar,
    }),
    [usuario, listo, error, entrarConClave, cargar],
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/* ------------------------------------------------------------------ modo demo */
function SesionDemo({ children }: { children: ReactNode }) {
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
      loginReal: false,
      usuario: actual,
      listo,
      error: fallo,
      entrar,
      entrarConClave: async () => {
        throw new Error("El login con correo está apagado: falta configurar Supabase en el frontend.");
      },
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
