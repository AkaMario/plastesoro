"use client";
// Zona del Punto 2 (VALIDATOR_P2): consola de escritorio o tablet junto a la báscula.
import type { ReactNode } from "react";
import { BellRing, Inbox, Link2, Scale } from "lucide-react";
import Guardia from "@/components/shell/Guardia";
import ShellConsola, { type SeccionNav } from "@/components/shell/ShellConsola";

const SECCIONES: SeccionNav[] = [
  {
    items: [
      { href: "/p2", texto: "Bandeja", icono: Inbox, exacto: true },
      { href: "/p2/lotes", texto: "Lotes", icono: Scale },
    ],
  },
  {
    titulo: "Control",
    items: [
      { href: "/p2/alertas", texto: "Alertas", icono: BellRing },
      { href: "/p2/ledger", texto: "Integridad del ledger", icono: Link2 },
    ],
  },
];

export default function ZonaP2({ children }: { children: ReactNode }) {
  return (
    <Guardia roles={["VALIDATOR_P2"]}>
      <ShellConsola zona="Punto 2" secciones={SECCIONES}>
        {children}
      </ShellConsola>
    </Guardia>
  );
}
