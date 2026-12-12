"use client";
// Armazón del reciclador y del driver. En el celular: barra superior con campana y avatar, y
// navegación inferior con botón central destacado. En escritorio la misma navegación pasa a una
// barra lateral fija y el contenido ocupa un lienzo ancho, sin la columna de teléfono.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Bell } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import { ROL_NOMBRE } from "@/lib/formato";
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
  const activo = (href: string, exacto?: boolean) => (exacto ? ruta === href : ruta === href || ruta.startsWith(href + "/"));

  return (
    <div className={s.movil}>
      {/* escritorio: la navegación inferior se convierte en barra lateral */}
      <aside className={s.movilLateral}>
        <div className={s.lateralMarca}>
          <Link href={base} aria-label="Inicio">
            <Logo tamano={24} />
          </Link>
          <span className={s.lateralZona}>{base === "/driver" ? "Conducción" : "Reciclador"}</span>
        </div>
        <nav className={s.lateralNav} aria-label="Navegación principal">
          {nav.map(({ href, texto, icono: Icono, exacto }) => (
            <Link key={href} href={href} className={s.lateralItem} aria-current={activo(href, exacto) ? "page" : undefined}>
              <Icono size={18} strokeWidth={1.9} />
              {texto}
            </Link>
          ))}
        </nav>
        <div className={s.lateralUsuario}>
          <Link href={`${base}/perfil`} aria-label="Perfil">
            <Avatar nombre={usuario.full_name} tamano={34} />
          </Link>
          <div>
            <strong>{usuario.full_name}</strong>
            <span>{ROL_NOMBRE[usuario.role]}</span>
          </div>
        </div>
      </aside>

      <div className={s.movilCuerpo}>
        <header className={s.movilBarra}>
          <Link href={base} aria-label="Inicio" className={s.movilLogo}>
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
          {nav.map(({ href, texto, icono: Icono, central, exacto }) => (
            <Link key={href} href={href} className={central ? s.navCentral : s.navItem} aria-current={activo(href, exacto) ? "page" : undefined}>
              <span className={s.navIcono}>
                <Icono size={central ? 26 : 21} strokeWidth={central ? 2.2 : 1.9} />
              </span>
              <span className={s.navTexto}>{texto}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  );
}
