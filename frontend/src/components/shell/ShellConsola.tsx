"use client";
// Armazón de consola (Punto 2, empresa, flota y admin): barra lateral con secciones y barra superior
// con el usuario. En pantallas chicas la barra lateral se vuelve un cajón.
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { LogOut, Menu, X } from "lucide-react";
import { useSesion, useUsuario } from "@/lib/sesion";
import { ROL_NOMBRE } from "@/lib/formato";
import { Avatar } from "@/components/ui";
import Logo from "@/components/marca/Logo";
import CambioRol from "./CambioRol";
import s from "./shell.module.css";

export type SeccionNav = { titulo?: string; items: { href: string; texto: string; icono: LucideIcon; exacto?: boolean }[] };

export default function ShellConsola({ zona, secciones, children }: { zona: string; secciones: SeccionNav[]; children: ReactNode }) {
  const usuario = useUsuario();
  const { salir } = useSesion();
  const router = useRouter();
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);

  return (
    <div className={s.consola} data-abierto={abierto || undefined}>
      <aside className={s.lateral}>
        <div className={s.lateralMarca}>
          <Logo tamano={24} />
          <span className={s.lateralZona}>{zona}</span>
          <span className={s.lateralDemo}>
            <CambioRol />
          </span>
        </div>
        <nav className={s.lateralNav} aria-label="Secciones">
          {secciones.map((sec, i) => (
            <div key={i} className={s.seccion}>
              {sec.titulo && <span className={s.seccionTitulo}>{sec.titulo}</span>}
              {sec.items.map(({ href, texto, icono: Icono, exacto }) => {
                const activo = exacto ? ruta === href : ruta === href || ruta.startsWith(href + "/");
                return (
                  <Link key={href} href={href} className={s.lateralItem} aria-current={activo ? "page" : undefined} onClick={() => setAbierto(false)}>
                    <Icono size={18} strokeWidth={1.9} />
                    {texto}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className={s.lateralUsuario}>
          <Avatar nombre={usuario.full_name} tamano={34} />
          <div>
            <strong>{usuario.full_name}</strong>
            <span>{ROL_NOMBRE[usuario.role]}</span>
          </div>
          <button
            type="button"
            aria-label="Cambiar de usuario"
            title="Cambiar de usuario"
            onClick={() => {
              salir();
              router.replace("/entrar");
            }}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className={s.velo} onClick={() => setAbierto(false)} />
      <div className={s.consolaCuerpo}>
        <header className={s.consolaBarra}>
          <button type="button" className={s.hamburguesa} onClick={() => setAbierto((a) => !a)} aria-label={abierto ? "Cerrar menú" : "Abrir menú"}>
            {abierto ? <X size={20} /> : <Menu size={20} />}
          </button>
          <Logo tamano={20} className={s.logoBarra} />
          <span className={s.barraEspacio} />
          <CambioRol />
        </header>
        <main className={s.consolaContenido}>{children}</main>
      </div>
    </div>
  );
}
