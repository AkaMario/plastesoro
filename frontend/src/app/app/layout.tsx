"use client";
// Zona del reciclador (CITIZEN). Móvil primero.
import type { ReactNode } from "react";
import { Flame, Home, Map, ScanLine, Wallet } from "lucide-react";
import Guardia from "@/components/shell/Guardia";
import ShellMovil, { type ItemNav } from "@/components/shell/ShellMovil";

const NAV: ItemNav[] = [
  { href: "/app", texto: "Inicio", icono: Home, exacto: true },
  { href: "/app/mapa", texto: "Mapa", icono: Map },
  { href: "/app/escanear", texto: "Escanear", icono: ScanLine, central: true },
  { href: "/app/billetera", texto: "Billetera", icono: Wallet },
  { href: "/app/racha", texto: "Racha", icono: Flame },
];

export default function ZonaReciclador({ children }: { children: ReactNode }) {
  return (
    <Guardia roles={["CITIZEN"]}>
      <ShellMovil base="/app" nav={NAV}>
        {children}
      </ShellMovil>
    </Guardia>
  );
}
