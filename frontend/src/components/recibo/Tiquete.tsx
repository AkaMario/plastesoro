// Recibo impreso de la garita (térmico de 58 mm). Sin QR: lo que vale es el código, que el cajero
// escanea como código de barras o lo digita. El mismo tiquete se ve en la pantalla de la garita,
// en /recibo/[código] y es lo que sale por la impresora (window.print con estilos de impresión).
import { cop, distancia, fecha, peso } from "@/lib/formato";
import type { Recibo } from "@/lib/tipos";
import s from "./tiquete.module.css";

const ESTADO: Record<Recibo["status"], string> = {
  OPEN: "Abierto",
  ISSUED: "Por cobrar",
  REDEEMED: "Cobrado",
  EXPIRED: "Vencido",
};

export default function Tiquete({ recibo, id }: { recibo: Recibo; id?: string }) {
  const bono = recibo.choice === "VOUCHER";
  return (
    <article className={s.tiquete} id={id} data-estado={recibo.status}>
      <header>
        <strong>PLASTESORO</strong>
        <span>Recibo de reciclaje</span>
      </header>
      <hr />
      <dl>
        <div>
          <dt>Garita</dt>
          <dd>{recibo.nodeCode}</dd>
        </div>
        <div>
          <dt>Fecha</dt>
          <dd>{fecha(recibo.issuedAt)}</dd>
        </div>
        <div>
          <dt>Envases</dt>
          <dd>{recibo.depositsCount}</dd>
        </div>
        <div>
          <dt>Peso</dt>
          <dd>{peso(recibo.weightG)}</dd>
        </div>
      </dl>
      <hr />
      <p className={s.eleccion}>{bono ? "BONO (+20 %)" : "EFECTIVO"}</p>
      <p className={s.valor}>{cop(recibo.payoutCop)}</p>
      {bono && <p className={s.nota}>En el punto de canje te dan un bono para restaurantes y tiendas aliadas.</p>}
      <div className={s.codigo}>
        <Barras texto={recibo.code} />
        <b>{recibo.code}</b>
      </div>
      {recibo.status !== "ISSUED" && <p className={s.sello}>{ESTADO[recibo.status]}</p>}
      <p className={s.vence}>Cóbralo antes del {fecha(recibo.expiresAt, false)}</p>
      {!!recibo.redemptionPoints?.length && (
        <>
          <hr />
          <p className={s.titulo}>Dónde cobrar</p>
          <ul>
            {recibo.redemptionPoints.map((p) => (
              <li key={p.id}>
                <b>{p.name.replace("Punto de canje ", "")}</b>
                {p.distance_m != null && <span> · {distancia(p.distance_m)}</span>}
                <small>{p.hours}</small>
              </li>
            ))}
          </ul>
        </>
      )}
      <hr />
      <footer>Consulta tu recibo en plastesoro.co/recibo</footer>
    </article>
  );
}

/**
 * Código de barras Code 39 (lo leen todos los lectores de caja y se imprime nítido en térmica).
 * Code 39 admite A–Z, 0–9 y «-», justo el alfabeto de los códigos de recibo.
 */
const C39: Record<string, string> = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw", "5": "wnnwwnnnn",
  "6": "nnwwwnnnn", "7": "nnnwnnwnw", "8": "wnnwnnwnn", "9": "nnwwnnwnn", A: "wnnnnwnnw", B: "nnwnnwnnw",
  C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn", F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn",
  I: "nnwnnwwnn", J: "nnnnwwwnn", K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww",
  O: "wnnnwnnwn", P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
  U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn", Z: "nwwnwnnnn",
  "-": "nwnnnnwnw", "*": "nwnnwnwnn",
};

export function Barras({ texto, alto = 46 }: { texto: string; alto?: number }) {
  const barras: { x: number; w: number }[] = [];
  let x = 0;
  for (const ch of `*${texto.toUpperCase()}*`) {
    const patron = C39[ch];
    if (!patron) continue;
    [...patron].forEach((t, i) => {
      const w = t === "w" ? 3 : 1;
      if (i % 2 === 0) barras.push({ x, w });
      x += w;
    });
    x += 1; // espacio entre caracteres
  }
  return (
    <svg className={s.barras} viewBox={`0 0 ${x} ${alto}`} preserveAspectRatio="none" role="img" aria-label={`Código ${texto}`}>
      {barras.map((b, i) => (
        <rect key={i} x={b.x} y={0} width={b.w} height={alto} />
      ))}
    </svg>
  );
}
