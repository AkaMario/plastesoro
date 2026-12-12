// /recibo: formulario para digitar el código impreso.
import { Suspense } from "react";
import type { Metadata } from "next";
import Consulta from "./Consulta";

export const metadata: Metadata = { title: "Consultar recibo · Plastesoro" };

export default function Pagina() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "var(--fondo)" }} />}>
      <Consulta />
    </Suspense>
  );
}
