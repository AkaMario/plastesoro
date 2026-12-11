// /entrar lee ?siguiente= (a dónde quería ir) y ?rol= (desde la intro), que solo existen en el
// navegador: el selector va dentro de <Suspense> para no bloquear el prerender.
import { Suspense } from "react";
import Entrar from "./Entrar";

export const metadata = { title: "Plastesoro · Entrar" };

export default function Pagina() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "var(--fondo)" }} />}>
      <Entrar />
    </Suspense>
  );
}
