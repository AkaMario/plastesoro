// Inicio de sesión de una puerta (rol). Se llega desde /entrar con ?zona=/canje.
import { Suspense } from "react";
import type { Metadata } from "next";
import IniciarSesion from "./IniciarSesion";

export const metadata: Metadata = { title: "Iniciar sesión · Plastesoro" };

export default function Pagina() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "var(--fondo)" }} />}>
      <IniciarSesion />
    </Suspense>
  );
}
