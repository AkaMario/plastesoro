"use client";
// Zona del driver (DRIVER y operador de flota). Móvil primero: se usa en la calle, con el celular.
import type { ReactNode } from "react";
import { ClipboardList, Home, Route, UserRound, Wallet } from "lucide-react";
import Guardia from "@/components/shell/Guardia";
import ShellMovil, { type ItemNav } from "@/components/shell/ShellMovil";
import ReporteGps from "@/components/driver/ReporteGps";

const NAV: ItemNav[] = [
  { href: "/driver", texto: "Inicio", icono: Home, exacto: true },
  { href: "/driver/ordenes", texto: "Órdenes", icono: ClipboardList },
  { href: "/driver/ruta", texto: "Ruta", icono: Route, central: true },
  { href: "/driver/billetera", texto: "Ganancias", icono: Wallet },
  { href: "/driver/perfil", texto: "Perfil", icono: UserRound },
];

export default function ZonaDriver({ children }: { children: ReactNode }) {
  return (
    <Guardia roles={["DRIVER", "FLEET_OPERATOR"]}>
      <ReporteGps />
      <ShellMovil base="/driver" nav={NAV}>
        {children}
      </ShellMovil>
    </Guardia>
  );
}
