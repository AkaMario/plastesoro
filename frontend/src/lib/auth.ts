// Login con Supabase Auth (correo y contraseña) sin SDK: se usa la API REST de GoTrue.
// Se enciende solo si NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY están definidas;
// si no, la app sigue en modo demo (elegir un usuario del seed).
// La llave anon es pública por diseño. La service_role NUNCA va aquí: solo en el backend.
const URL_SB = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/+$/, "");
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const LOGIN_REAL = !!(URL_SB && ANON);

const LLAVE = "plastesoro.auth";

export type SesionAuth = { access_token: string; refresh_token: string; expires_at: number; email: string };

export class ErrorAuth extends Error {}

async function token(cuerpo: Record<string, string>, tipo: "password" | "refresh_token") {
  let r: Response;
  try {
    r = await fetch(`${URL_SB}/auth/v1/token?grant_type=${tipo}`, {
      method: "POST",
      headers: { apikey: ANON, "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorAuth("No hay conexión con el servicio de login.");
  }
  const d = (await r.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: { email?: string };
    error_description?: string;
    msg?: string;
    error_code?: string;
  };
  if (!r.ok || !d.access_token || !d.refresh_token) {
    if (r.status === 400 && tipo === "password") throw new ErrorAuth("Correo o contraseña incorrectos.");
    if (r.status === 429) throw new ErrorAuth("Demasiados intentos. Espera un momento.");
    throw new ErrorAuth(tipo === "refresh_token" ? "Tu sesión venció. Vuelve a entrar." : (d.error_description ?? d.msg ?? "No se pudo entrar."));
  }
  const s: SesionAuth = {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: Date.now() + (d.expires_in ?? 3600) * 1000,
    email: d.user?.email ?? cuerpo.email ?? "",
  };
  localStorage.setItem(LLAVE, JSON.stringify(s));
  return s;
}

export const entrarConCorreo = (email: string, password: string) => token({ email: email.trim().toLowerCase(), password }, "password");

export function sesionGuardada(): SesionAuth | null {
  try {
    const s = JSON.parse(localStorage.getItem(LLAVE) ?? "null") as SesionAuth | null;
    return s?.access_token ? s : null;
  } catch {
    return null;
  }
}

/** Devuelve una sesión vigente (renueva si le queda menos de 2 minutos) o null. */
export async function sesionVigente(): Promise<SesionAuth | null> {
  const s = sesionGuardada();
  if (!s) return null;
  if (s.expires_at - Date.now() > 120_000) return s;
  try {
    return await token({ refresh_token: s.refresh_token }, "refresh_token");
  } catch {
    cerrarSesionAuth();
    return null;
  }
}

export function cerrarSesionAuth() {
  const s = sesionGuardada();
  localStorage.removeItem(LLAVE);
  if (s && LOGIN_REAL) {
    // Revoca el refresh token en Supabase; si falla, la sesión local ya se borró.
    void fetch(`${URL_SB}/auth/v1/logout`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${s.access_token}` } }).catch(() => {});
  }
}
