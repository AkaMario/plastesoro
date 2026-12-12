"use client";
// Entrar: una puerta por rol. Mientras AUTH_ENABLED=false se elige un usuario del seed (modo demo);
// con el login encendido, aquí va el formulario de Supabase y el rol sale de GET /auth/me.
// Redirección: ?siguiente=/driver/ruta abre esa puerta y, al entrar, lleva a esa ruta si el rol la
// puede ver (si no, a la zona del rol). ?rol=CITIZEN (desde la intro) solo preselecciona la puerta.
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Building2,
  ChevronDown,
  Lock,
  Monitor,
  MonitorSmartphone,
  Recycle,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Truck,
  type LucideIcon,
} from "lucide-react";
import Logo from "@/components/marca/Logo";
import { Avatar, CajaError, Insignia } from "@/components/ui";
import { PUERTAS, USUARIOS_DEMO, ZONA, destinoPara, puertaDe, type Puerta } from "@/lib/demo";
import { ROL_NOMBRE } from "@/lib/formato";
import { useSesion } from "@/lib/sesion";
import type { Rol } from "@/lib/tipos";
import s from "./entrar.module.css";

const ICONO: Record<string, LucideIcon> = { "/app": Recycle, "/driver": Truck, "/p2": ScanLine, "/b2b": Building2, "/admin": ShieldCheck };

/** Solo rutas internas: evita que ?siguiente= mande a otro sitio. */
const rutaSegura = (r: string | null) => (r && r.startsWith("/") && !r.startsWith("//") ? r : null);

export default function Entrar() {
  const { entrar, usuario } = useSesion();
  const router = useRouter();
  const params = useSearchParams();
  const siguiente = rutaSegura(params.get("siguiente"));
  const rolPedido = params.get("rol") as Rol | null;
  const pedida = puertaDe(siguiente) ?? PUERTAS.find((p) => rolPedido && p.roles.includes(rolPedido));

  const [abierta, setAbierta] = useState<string | null>(pedida?.zona ?? null);
  const [entrando, setEntrando] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  async function elegir(id: string) {
    setEntrando(id);
    setError(null);
    try {
      const u = await entrar(id);
      router.push(destinoPara(u.role, siguiente));
    } catch (e) {
      setError(e);
      setEntrando(null);
    }
  }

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
          <p>Reciclador, driver, Punto 2 y empresa trabajan sobre el mismo lote: lo que uno hace, los demás lo ven.</p>
        </div>
        <ol className={s.pasos}>
          <li>Depositas en la caneca</li>
          <li>El driver lo recoge sellado</li>
          <li>Punto 2 lo pesa y aprueba</li>
          <li>El pago llega a tu billetera</li>
        </ol>
      </section>

      <section className={s.panel}>
        <div className={s.panelCabeza}>
          <Insignia tono="aviso" punto>
            Modo demo · login apagado
          </Insignia>
          <h2>¿Por dónde entras?</h2>
          <p>Cada rol tiene su propia puerta. Elige la tuya y entra con un usuario de prueba.</p>
        </div>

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

        <CajaError error={error} titulo="No pudimos entrar" />

        <div className={s.puertas}>
          {PUERTAS.map((p) => (
            <TarjetaPuerta
              key={p.zona}
              p={p}
              abierta={abierta === p.zona}
              onAbrir={() => setAbierta((a) => (a === p.zona ? null : p.zona))}
              entrando={entrando}
              onElegir={elegir}
            />
          ))}
          <Link href="/garita" className={s.puerta} data-garita>
            <div className={s.puertaCabeza}>
              <span className={s.puertaIcono}>
                <MonitorSmartphone size={20} />
              </span>
              <span className={s.puertaTexto}>
                <strong>Pantalla de la garita</strong>
                <small>El kiosco de la caneca, con QR y simulador de hardware. No necesita usuario.</small>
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

function TarjetaPuerta({
  p,
  abierta,
  onAbrir,
  entrando,
  onElegir,
}: {
  p: Puerta;
  abierta: boolean;
  onAbrir: () => void;
  entrando: string | null;
  onElegir: (id: string) => void;
}) {
  const Icono = ICONO[p.zona] ?? Recycle;
  const usuarios = USUARIOS_DEMO.filter((u) => p.roles.includes(u.rol));
  const Disp = p.dispositivo === "Celular" ? Smartphone : Monitor;
  return (
    <div className={s.puerta} data-abierta={abierta || undefined}>
      <button type="button" className={s.puertaCabeza} onClick={onAbrir} aria-expanded={abierta}>
        <span className={s.puertaIcono}>
          <Icono size={20} />
        </span>
        <span className={s.puertaTexto}>
          <strong>
            {p.titulo}
            {!p.lista && <em>En construcción</em>}
          </strong>
          <small>{p.hace}</small>
        </span>
        <code className={s.ruta}>{p.zona}</code>
        <ChevronDown size={18} className={s.flecha} />
      </button>
      {abierta && (
        <div className={s.puertaCuerpo}>
          <div className={s.puertaMeta}>
            <span>
              <Disp size={14} /> {p.dispositivo}
            </span>
            {p.pantallas.map((x) => (
              <span key={x}>{x}</span>
            ))}
          </div>
          {usuarios.map((u) => (
            <button
              key={u.id}
              type="button"
              className={s.usuario}
              onClick={() => onElegir(u.id)}
              disabled={!!entrando}
              data-cargando={entrando === u.id || undefined}
            >
              <Avatar nombre={u.nombre} tamano={38} />
              <span className={s.usuarioTexto}>
                <strong>Entrar como {u.nombre}</strong>
                <small>{u.quien}</small>
              </span>
              <span className={s.usuarioDestino}>
                {ZONA[u.rol]} <ArrowRight size={16} />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
