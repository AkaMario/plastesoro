"use client";
// Zona del punto de canje (REDEMPTION_CASHIER): computador o tablet en la caja, con lector de barras.
import type { ReactNode } from "react";
import { History, MapPinned, ScanBarcode } from "lucide-react";
import Guardia from "@/components/shell/Guardia";
import ShellConsola, { type SeccionNav } from "@/components/shell/ShellConsola";

const SECCIONES: SeccionNav[] = [
  {
    items: [
      { href: "/canje", texto: "Cobrar recibos", icono: ScanBarcode, exacto: true },
      { href: "/canje/hoy", texto: "Canjes de hoy", icono: History },
      { href: "/canje/puntos", texto: "Puntos y aliados", icono: MapPinned },
    ],
  },
];

export default function ZonaCanje({ children }: { children: ReactNode }) {
  return (
    <Guardia roles={["REDEMPTION_CASHIER"]}>
      <ShellConsola zona="Punto de canje" secciones={SECCIONES}>
        {children}
      </ShellConsola>
    </Guardia>
  );
}
