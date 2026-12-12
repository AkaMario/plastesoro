"use client";
// Entrar: el direccionamiento. Una puerta por rol; al elegirla se va a /entrar/sesion?zona=…,
// la vista de inicio de sesión de esa puerta (correo y contraseña, o usuarios de prueba en modo demo).
// ?siguiente=/driver/ruta resalta la puerta que corresponde y se conserva hasta después de entrar.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Recycle, Banknote, Route, Building2, Lock, Monitor, MonitorSmartphone, ScanLine, ShieldCheck, Smartphone, Store, Truck, type LucideIcon } from "lucide-react";
import Logo from "@/components/marca/Logo";
import { Avatar, CajaError, Insignia } from "@/components/ui";
import { PUERTAS, destinoPara, puertaDe, type Puerta } from "@/lib/demo";
import { ROL_NOMBRE } from "@/lib/formato";
import { useSesion } from "@/lib/sesion";
import type { Rol } from "@/lib/tipos";
import s from "./entrar.module.css";

export const ICONO: Record<string, LucideIcon> = { "/app": Recycle, "/canje": Banknote, "/aliado": Store, "/driver": Truck, "/p2": ScanLine, "/b2b": Building2, "/admin": ShieldCheck };

/** Solo rutas internas: evita que ?siguiente= mande a otro sitio. */
export const rutaSegura = (r: string | null) => (r && r.startsWith("/") && !r.startsWith("//") ? r : null);

export default function Entrar() {
  const { loginReal, usuario, error: errorSesion } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const siguiente = rutaSegura(params.get("siguiente"));
  const rolPedido = params.get("rol") as Rol | null;
  const pedida = puertaDe(siguiente) ?? PUERTAS.find((p) => rolPedido && p.roles.includes(rolPedido));
  const hacia = (p: Puerta) => `/entrar/sesion?zona=${encodeURIComponent(p.zona)}${siguiente ? `&siguiente=${encodeURIComponent(siguiente)}` : ""}`;

  return (
    <main className={s.pantalla}>
      <section className={s.marca}>
        <Link href="/" aria-label="Volver a la presentación">
          <Logo tamano={34} />
        </Link>
        <div>
          <h1>
            Cada envase, <em>trazable</em> hasta el pago.
          </h1>
          <p>Quien recicla no necesita cuenta: la garita le imprime un recibo. Aquí entra el equipo que hace que ese recibo valga.</p>
        </div>
        <ol className={s.pasos}>
          <li>Deposita y la garita imprime el recibo</li>
          <li>Lo cobra en un punto de canje: efectivo o bono</li>
          <li>El driver recoge el saco sellado</li>
          <li>Punto 2 lo audita y se liquida</li>
        </ol>
        <Link href="/recorrido" className={s.recorrido}>
          <span className={s.recorridoIcono}>
            <Route size={24} />
          </span>
          <span className={s.recorridoTexto}>
            <small>Para el jurado · sin iniciar sesión</small>
            <strong>Ver el recorrido completo en 3D</strong>
            <span>Del envase al pago: garita, punto de canje, driver, Punto 2 y empresa.</span>
          </span>
          <ArrowRight size={22} className={s.recorridoFlecha} />
        </Link>
      </section>

      <section className={s.panel}>
        <div className={s.panelCabeza}>
          {loginReal ? (
            <Insignia tono="exito" punto>
              Acceso con cuenta
            </Insignia>
          ) : (
            <Insignia tono="aviso" punto>
              Modo demo · login apagado
            </Insignia>
          )}
          <h2>¿Por dónde entras?</h2>
          <p>Elige tu puerta. En la siguiente pantalla inicias sesión con tu usuario y entras a tu zona.</p>
        </div>

        {loginReal && errorSesion && !usuario && <CajaError error={new Error(errorSesion)} titulo="No pudimos abrir tu sesión" />}

        {siguiente && pedida && (
          <div className={s.aviso}>
            <Lock size={16} />
            <span>
              Para abrir <code>{siguiente}</code> entra como <b>{pedida.titulo}</b>.
            </span>
          </div>
        )}

        {usuario && (
          <button type="button" className={s.continuar} onClick={() => router.push(destinoPara(usuario.role, siguiente))}>
            <Avatar nombre={usuario.full_name} tamano={40} />
            <span>
              <strong>Continuar como {usuario.full_name}</strong>
              <small>
                {ROL_NOMBRE[usuario.role]} · {destinoPara(usuario.role, siguiente)}
              </small>
            </span>
            <ArrowRight size={18} />
          </button>
        )}

        <div className={s.puertas}>
          {PUERTAS.map((p) => (
            <TarjetaPuerta key={p.zona} p={p} href={hacia(p)} resaltada={pedida?.zona === p.zona} />
          ))}
          <Link href="/garita" className={s.puerta} data-garita>
            <div className={s.puertaCabeza}>
              <span className={s.puertaIcono}>
                <MonitorSmartphone size={20} />
              </span>
              <span className={s.puertaTexto}>
                <strong>Pantalla de la garita</strong>
                <small>El kiosco de la caneca: suma lo que llevas, eliges efectivo o bono e imprime el recibo. Con simulador de hardware.</small>
              </span>
              <code className={s.ruta}>/garita</code>
              <ArrowRight size={18} className={s.flecha} />
            </div>
          </Link>
        </div>
      </section>
    </main>
  );
}

function TarjetaPuerta({ p, href, resaltada }: { p: Puerta; href: string; resaltada: boolean }) {
  const Icono = ICONO[p.zona] ?? ShieldCheck;
  const Disp = p.dispositivo === "Celular" ? Smartphone : Monitor;
  return (
    <Link href={href} className={s.puerta} data-abierta={resaltada || undefined}>
      <div className={s.puertaCabeza}>
        <span className={s.puertaIcono}>
          <Icono size={20} />
        </span>
        <span className={s.puertaTexto}>
          <strong>
            {p.titulo}
            {!p.lista && <em>En construcción</em>}
          </strong>
          <small>
            {p.hace} <Disp size={12} style={{ verticalAlign: "-2px" }} /> {p.dispositivo}
          </small>
        </span>
        <code className={s.ruta}>{p.zona}</code>
        <ArrowRight size={18} className={s.flecha} />
      </div>
    </Link>
  );
}
