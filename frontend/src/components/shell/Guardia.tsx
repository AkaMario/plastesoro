"use client";
// Guardia de zona.
// - Sin sesión → /entrar?siguiente=<ruta pedida>, para volver aquí después de entrar.
// - Con un rol que no es de esta zona → pantalla que explica de quién es la zona y ofrece ir a la
//   propia o cambiar de usuario (en vez de redirigir en silencio).
// PLATFORM_ADMIN entra a todas (igual que en el RBAC de la API).
import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldX } from "lucide-react";
import { useSesion } from "@/lib/sesion";
import { ZONA, puertaDe } from "@/lib/demo";
import { ROL_NOMBRE } from "@/lib/formato";
import type { Rol } from "@/lib/tipos";
import { SimboloP } from "@/components/marca/Logo";
import EstadoPagina from "@/components/marca/EstadoPagina";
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
      <EstadoPagina
        titulo="Sin acceso"
        icono={<ShieldX size={38} />}
        descripcion={<>Entraste como <strong>{usuario.full_name}</strong> ({ROL_NOMBRE[usuario.role]}). Esta sección requiere acceso de {puerta?.titulo ?? roles.map((r) => ROL_NOMBRE[r]).join(" o ")}.</>}
      >
        <Link href={suya}>Ir a mi zona</Link>
        <button type="button" onClick={() => {
          salir();
          router.replace(`/entrar?siguiente=${encodeURIComponent(ruta)}`);
        }}>Entrar con otro usuario</button>
      </EstadoPagina>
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
