// Consulta pública de un recibo: sin sesión, con el código impreso. Muestra si vale, cuánto y dónde cobrar.
import { Suspense } from "react";
import type { Metadata } from "next";
import Consulta from "../Consulta";

export const metadata: Metadata = { title: "Consultar recibo · Plastesoro" };

export default function Pagina() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "var(--fondo)" }} />}>
      <Consulta />
    </Suspense>
  );
}
