"use client";
// Armazón móvil (reciclador y driver): barra superior con saludo, campana y avatar; navegación
// inferior con botón central destacado. En escritorio se ve como una columna de teléfono centrada.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Bell } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import type { Notificacion } from "@/lib/tipos";
import { Avatar } from "@/components/ui";
import Logo from "@/components/marca/Logo";
import CambioRol from "./CambioRol";
import s from "./shell.module.css";

export type ItemNav = { href: string; texto: string; icono: LucideIcon; central?: boolean; exacto?: boolean };

export default function ShellMovil({ base, nav, children }: { base: string; nav: ItemNav[]; children: ReactNode }) {
  const usuario = useUsuario();
  const ruta = usePathname();
  const { datos: sinLeer } = useConsulta<Notificacion[]>(`/users/${usuario.id}/notifications?unreadOnly=true&limit=20`, { cadaMs: 20000 });
  const pendientes = sinLeer?.length ?? 0;

  return (
    <div className={s.movil}>
      <header className={s.movilBarra}>
        <Link href={base} aria-label="Inicio">
          <Logo tamano={22} className={s.logoClaro} />
        </Link>
        <div className={s.movilAcciones}>
          <CambioRol />
          <Link href={`${base}/notificaciones`} className={s.campana} aria-label={`Notificaciones${pendientes ? `, ${pendientes} sin leer` : ""}`}>
            <Bell size={20} />
            {pendientes > 0 && <span>{pendientes > 9 ? "9+" : pendientes}</span>}
          </Link>
          <Link href={`${base}/perfil`} aria-label="Perfil">
            <Avatar nombre={usuario.full_name} tamano={34} />
          </Link>
        </div>
      </header>

      <main className={s.movilContenido}>{children}</main>

      <nav className={s.movilNav} aria-label="Navegación principal">
        {nav.map(({ href, texto, icono: Icono, central, exacto }) => {
          const activo = exacto ? ruta === href : ruta === href || ruta.startsWith(href + "/");
          return (
            <Link key={href} href={href} className={central ? s.navCentral : s.navItem} aria-current={activo ? "page" : undefined}>
              <span className={s.navIcono}>
                <Icono size={central ? 26 : 21} strokeWidth={central ? 2.2 : 1.9} />
              </span>
              <span className={s.navTexto}>{texto}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
