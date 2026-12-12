// La garita no pasa por una guardia de sesión: el id del nodo sale de la URL en el cliente,
// así que el kiosco va dentro de <Suspense> para no bloquear el prerender.
import { Suspense } from "react";
import Kiosco from "./Kiosco";

export default function Pagina() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "var(--marca)" }} />}>
      <Kiosco />
    </Suspense>
  );
}
