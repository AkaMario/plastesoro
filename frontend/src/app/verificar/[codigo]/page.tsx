// Verificación pública de un certificado Ley REP. No pide sesión: cualquiera con el código lo comprueba.
import { Suspense } from "react";
import type { Metadata } from "next";
import Verificar from "./Verificar";

export const metadata: Metadata = { title: "Verificar certificado Ley REP · Plastesoro" };

export default function Pagina() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "var(--fondo)" }} />}>
      <Verificar />
    </Suspense>
  );
}
