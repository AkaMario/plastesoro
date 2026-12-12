// Cliente HTTP de la API de Plastesoro.
// - Base: NEXT_PUBLIC_API_URL (por defecto http://localhost:3000).
// - Todo POST lleva Idempotency-Key (regla de la API): si no se pasa una, se genera.
// - Los errores llegan como { statusCode, message, issues } y se traducen a mensajes para personas.

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues?: { path?: (string | number)[]; message: string }[],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

function url(ruta: string, query?: Query, base = API_URL) {
  const u = new URL(base + ruta, typeof window === "undefined" ? "http://localhost" : window.location.origin);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, String(v));
  return u.toString();
}

/** Token de sesión (Supabase) cuando el login esté encendido. Hoy AUTH_ENABLED=false y queda vacío. */
let token: string | null = null;
export function fijarToken(t: string | null) {
  token = t;
}

export function nuevaClave() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function pedir<T>(metodo: string, ruta: string, opts: { query?: Query; cuerpo?: unknown; clave?: string; base?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.cuerpo !== undefined) headers["Content-Type"] = "application/json";
  if (metodo === "POST") headers["Idempotency-Key"] = opts.clave ?? nuevaClave();
  if (token && !opts.base) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(url(ruta, opts.query, opts.base), {
      method: metodo,
      headers,
      body: opts.cuerpo === undefined ? undefined : JSON.stringify(opts.cuerpo),
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "No hay conexión con el servidor de Plastesoro. Revisa que la API esté encendida.");
  }

  const texto = await res.text();
  const datos = texto ? safeJson(texto) : null;
  if (!res.ok) {
    const crudo = datos && typeof datos === "object" ? (datos as { message?: unknown; issues?: ApiError["issues"] }) : {};
    const mensaje = Array.isArray(crudo.message) ? crudo.message.join(", ") : typeof crudo.message === "string" ? crudo.message : "";
    throw new ApiError(res.status, traducir(res.status, mensaje), crudo.issues);
  }
  return datos as T;
}

function safeJson(t: string) {
  try {
    return JSON.parse(t);
  } catch {
    return t;
  }
}

/** Mensaje claro según el código (convención de la API: 400/401/403/404/409/422). */
function traducir(status: number, mensaje: string) {
  const base: Record<number, string> = {
    400: "Revisa los datos: hay un campo inválido.",
    401: "Tu sesión venció. Vuelve a entrar.",
    403: "No tienes permiso para hacer esto.",
    404: "No encontramos lo que buscas.",
    409: "El estado actual no permite esta acción.",
    422: "No se cumple una regla del negocio.",
    429: "Demasiados intentos. Espera un momento.",
  };
  if (mensaje && status !== 500) return mensaje;
  return base[status] ?? "Algo falló en el servidor. Intenta de nuevo.";
}

export const api = {
  get: <T>(ruta: string, query?: Query) => pedir<T>("GET", ruta, { query }),
  post: <T>(ruta: string, cuerpo?: unknown, clave?: string) => pedir<T>("POST", ruta, { cuerpo: cuerpo ?? {}, clave }),
  patch: <T>(ruta: string, cuerpo: unknown) => pedir<T>("PATCH", ruta, { cuerpo }),
  delete: <T>(ruta: string) => pedir<T>("DELETE", ruta),
};

/**
 * Cliente de la caneca: va por el proxy /api/garita del servidor de Next, que firma con HMAC como
 * lo haría la caneca física. Lo usan la pantalla del kiosco y su simulador de hardware.
 */
const GARITA = "/api/garita";
export const apiGarita = {
  get: <T>(ruta: string, query?: Query) => pedir<T>("GET", ruta, { query, base: GARITA }),
  post: <T>(ruta: string, cuerpo?: unknown, clave?: string) => pedir<T>("POST", ruta, { cuerpo: cuerpo ?? {}, clave, base: GARITA }),
};

export function mensajeDe(e: unknown) {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return "Algo salió mal.";
}
