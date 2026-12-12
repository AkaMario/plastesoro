"use client";

import type { ReactNode } from "react";
import { Activity, ClipboardList, MapPinned, Receipt, ShieldCheck, Users, Wallet } from "lucide-react";
import Guardia from "@/components/shell/Guardia";
import ShellConsola, { type SeccionNav } from "@/components/shell/ShellConsola";

const SECCIONES: SeccionNav[] = [{
  items: [
    { href: "/admin", texto: "Estado del sistema", icono: Activity, exacto: true },
    { href: "/admin/identidad", texto: "Organizaciones y usuarios", icono: Users },
    { href: "/admin/kyc", texto: "Verificación de identidad", icono: ShieldCheck },
    { href: "/admin/retiros", texto: "Retiros", icono: Wallet },
    { href: "/admin/zonas", texto: "Zonas", icono: MapPinned },
    { href: "/admin/facturacion", texto: "Facturación mensual", icono: Receipt },
    { href: "/admin/bitacora", texto: "Bitácora", icono: ClipboardList },
  ],
}];

export default function ZonaOperacion({ children }: { children: ReactNode }) {
  return (
    <Guardia roles={["PLATFORM_ADMIN"]}>
      <ShellConsola zona="Operación" secciones={SECCIONES}>{children}</ShellConsola>
    </Guardia>
  );
}
