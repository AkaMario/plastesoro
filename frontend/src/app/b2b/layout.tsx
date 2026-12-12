"use client";
// Zona de empresa (B2B_ADMIN) y operador de flota (FLEET_OPERATOR, menú reducido). Escritorio.
import type { ReactNode } from "react";
import { BarChart3, BellRing, Boxes, FileBadge2, LayoutDashboard, MapPinned, Receipt, Route, Settings, Truck, Users } from "lucide-react";
import Guardia from "@/components/shell/Guardia";
import ShellConsola, { type SeccionNav } from "@/components/shell/ShellConsola";
import { useSesion } from "@/lib/sesion";

const COMPLETO: SeccionNav[] = [
  {
    items: [
      { href: "/b2b", texto: "Resumen", icono: LayoutDashboard, exacto: true },
      { href: "/b2b/canecas", texto: "Canecas", icono: MapPinned },
      { href: "/b2b/lotes", texto: "Lotes", icono: Boxes },
      { href: "/b2b/ordenes", texto: "Recolecciones", icono: Route },
      { href: "/b2b/alertas", texto: "Alertas", icono: BellRing },
    ],
  },
  { titulo: "Análisis", items: [{ href: "/b2b/inteligencia", texto: "Inteligencia de ubicación", icono: BarChart3 }] },
  {
    titulo: "Empresa",
    items: [
      { href: "/b2b/flota", texto: "Flota", icono: Truck },
      { href: "/b2b/equipo", texto: "Equipo", icono: Users },
      { href: "/b2b/facturacion", texto: "Facturación", icono: Receipt },
      { href: "/b2b/certificados", texto: "Certificados Ley REP", icono: FileBadge2 },
      { href: "/b2b/ajustes", texto: "Ajustes", icono: Settings },
    ],
  },
];

/** Lo que el RBAC de la API le permite al operador de flota. */
const SOLO_FLOTA = new Set(["/b2b", "/b2b/canecas", "/b2b/lotes", "/b2b/ordenes", "/b2b/alertas", "/b2b/inteligencia", "/b2b/flota", "/b2b/equipo"]);

function Shell({ children }: { children: ReactNode }) {
  const { usuario } = useSesion();
  const flota = usuario?.role === "FLEET_OPERATOR";
  const secciones = flota
    ? COMPLETO.map((s) => ({ ...s, items: s.items.filter((i) => SOLO_FLOTA.has(i.href)) })).filter((s) => s.items.length)
    : COMPLETO;
  return (
    <ShellConsola zona={flota ? "Operador de flota" : "Empresa"} secciones={secciones}>
      {children}
    </ShellConsola>
  );
}

export default function ZonaEmpresa({ children }: { children: ReactNode }) {
  return (
    <Guardia roles={["B2B_ADMIN", "FLEET_OPERATOR"]}>
      <Shell>{children}</Shell>
    </Guardia>
  );
}
