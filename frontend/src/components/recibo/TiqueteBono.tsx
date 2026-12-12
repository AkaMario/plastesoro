// Bono impreso en el punto de canje: se cambia en un comercio aliado por comida o mercado.
import { cop, fecha } from "@/lib/formato";
import type { Comercio } from "@/lib/tipos";
import { Barras } from "./Tiquete";
import s from "./tiquete.module.css";

export default function TiqueteBono({ codigo, valorCop, vence, aliados = [] }: { codigo: string; valorCop: number; vence: string; aliados?: Comercio[] }) {
  return (
    <article className={s.tiquete}>
      <header>
        <strong>PLASTESORO</strong>
        <span>Bono de reciclaje</span>
      </header>
      <hr />
      <p className={s.eleccion}>VALE POR</p>
      <p className={s.valor}>{cop(valorCop)}</p>
      <p className={s.nota}>En comida, café o mercado en los comercios aliados.</p>
      <div className={s.codigo}>
        <Barras texto={codigo} />
        <b>{codigo}</b>
      </div>
      <p className={s.vence}>Úsalo antes del {fecha(vence, false)}</p>
      {aliados.length > 0 && (
        <>
          <hr />
          <p className={s.titulo}>Dónde usarlo</p>
          <ul>
            {aliados.slice(0, 5).map((a) => (
              <li key={a.id}>
                <b>{a.name.replace(" (demo)", "")}</b> · {a.address}
                {a.offer && <small>{a.offer}</small>}
              </li>
            ))}
          </ul>
        </>
      )}
      <hr />
      <footer>Un solo uso · no se cambia por dinero</footer>
    </article>
  );
}
