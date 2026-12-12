"use client";
// Guardia de zona.
// - Sin sesión → /entrar?siguiente=<ruta pedida>, para volver aquí después de entrar.
// - Con un rol que no es de esta zona → pantalla que explica de quién es la zona y ofrece ir a la
//   propia o cambiar de usuario (en vez de redirigir en silencio).
// PLATFORM_ADMIN entra a todas (igual que en el RBAC de la API).
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ShieldX } from "lucide-react";
import { useSesion } from "@/lib/sesion";
import { ZONA, puertaDe } from "@/lib/demo";
import { ROL_NOMBRE } from "@/lib/formato";
import type { Rol } from "@/lib/tipos";
import { SimboloP } from "@/components/marca/Logo";
import { Avatar } from "@/components/ui";
import s from "./shell.module.css";

export default function Guardia({ roles, children }: { roles: Rol[]; children: ReactNode }) {
  const { usuario, listo, salir } = useSesion();
  const router = useRouter();
  const permitido = !!usuario && (usuario.role === "PLATFORM_ADMIN" || roles.includes(usuario.role));

  // La ruta se lee del navegador (y no con usePathname) para no bloquear el prerender de las rutas
  // dinámicas: la guardia solo decide en el cliente, cuando ya se sabe quién entró.
  useEffect(() => {
    if (listo && !usuario) router.replace(`/entrar?siguiente=${encodeURIComponent(window.location.pathname)}`);
  }, [listo, usuario, router]);

  if (listo && usuario && !permitido) {
    const ruta = window.location.pathname;
    const puerta = puertaDe(ruta);
    const suya = ZONA[usuario.role] ?? "/entrar";
    return (
      <div className={s.ajena}>
        <div className={s.ajenaCaja}>
          <span className={s.ajenaIcono}>
            <ShieldX size={28} />
          </span>
          <h1>Esta zona es para {puerta?.titulo ?? roles.map((r) => ROL_NOMBRE[r]).join(" o ")}</h1>
          <p>
            Entraste como <b>{usuario.full_name}</b> ({ROL_NOMBRE[usuario.role]}). Cada rol tiene su propia puerta: la tuya es{" "}
            <code>{suya}</code>.
          </p>
          <Link href={suya} className={s.ajenaPrincipal}>
            <Avatar nombre={usuario.full_name} tamano={30} />
            Ir a mi zona
            <ArrowRight size={17} />
          </Link>
          <button
            type="button"
            className={s.ajenaSecundario}
            onClick={() => {
              salir();
              router.replace(`/entrar?siguiente=${encodeURIComponent(ruta)}`);
            }}
          >
            Entrar con otro usuario
          </button>
        </div>
      </div>
    );
  }

  if (!listo || !permitido)
    return (
      <div className={s.cargandoZona} aria-busy="true">
        <SimboloP tamano={44} dibujar />
      </div>
    );
  return <>{children}</>;
}
