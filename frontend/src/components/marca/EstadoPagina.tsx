import type { ReactNode } from "react";
import Logo from "./Logo";
import s from "./estado-pagina.module.css";

export default function EstadoPagina({ titulo, descripcion, icono, children }: {
  titulo: string;
  descripcion: ReactNode;
  icono: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className={s.pagina}>
      <div className={s.contenido}>
        <Logo tamano={28} />
        <div className={s.mensaje}>
          <span className={s.icono} aria-hidden>{icono}</span>
          <h1>{titulo}</h1>
          <p>{descripcion}</p>
          <div className={s.acciones}>{children}</div>
        </div>
      </div>
    </main>
  );
}
