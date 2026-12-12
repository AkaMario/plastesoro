"use client";
// Proveedores de cliente para toda la app: sesión y avisos.
import type { ReactNode } from "react";
import { ProveedorSesion } from "@/lib/sesion";
import { ProveedorAvisos } from "@/components/ui";

export default function Proveedores({ children }: { children: ReactNode }) {
  return (
    <ProveedorSesion>
      <ProveedorAvisos>{children}</ProveedorAvisos>
    </ProveedorSesion>
  );
}
