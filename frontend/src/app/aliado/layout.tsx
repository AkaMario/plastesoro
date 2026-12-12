"use client";
// Zona del comercio aliado (MERCHANT): restaurante o tienda del barrio, desde el celular de la caja.
import type { ReactNode } from "react";
import { History, MapPinned, ScanBarcode } from "lucide-react";
import Guardia from "@/components/shell/Guardia";
import ShellMovil, { type ItemNav } from "@/components/shell/ShellMovil";

const NAV: ItemNav[] = [
  { href: "/aliado", texto: "Recibir", icono: ScanBarcode, exacto: true, central: true },
  { href: "/aliado/bonos", texto: "Recibidos", icono: History },
  { href: "/aliado/mapa", texto: "Mapa", icono: MapPinned },
];

export default function ZonaAliado({ children }: { children: ReactNode }) {
  return (
    <Guardia roles={["MERCHANT"]}>
      <ShellMovil base="/aliado" nav={NAV}>
        {children}
      </ShellMovil>
    </Guardia>
  );
}
