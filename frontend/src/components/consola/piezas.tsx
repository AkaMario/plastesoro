"use client";
// Piezas de la consola del Punto 2: tabla de lotes y chip de polímero.
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ESTADO_LOTE, POLIMERO, haceCuanto, peso } from "@/lib/formato";
import type { Lote, Polimero } from "@/lib/tipos";
import { Insignia } from "@/components/ui";
import s from "./consola.module.css";

export function ChipPolimero({ p }: { p: Polimero }) {
  const info = POLIMERO[p];
  return (
    <span className={s.polimero} style={{ "--c": info?.color } as React.CSSProperties}>
      <i />
      {info?.nombre ?? p}
    </span>
  );
}

/** Columna de tiempo según el estado: lo que importa al operario en cada cola. */
function cuando(l: Lote) {
  if (l.state === "IN_TRANSIT") return { t: "Recogido", v: l.collected_at };
  if (l.state === "AUDITED_APPROVED" || l.state === "REJECTED") return { t: "Auditado", v: l.audited_at };
  if (l.state === "SETTLED") return { t: "Pagado", v: l.settled_at };
  return { t: "Creado", v: l.created_at };
}

export function TablaLotes({ lotes, vacio, compacta, base = "/p2" }: { lotes: Lote[]; vacio: string; compacta?: boolean; base?: string }) {
  if (!lotes.length) return <p className={s.tablaVacia}>{vacio}</p>;
  return (
    <div className={s.tablaCaja}>
      <table className={s.tabla}>
        <thead>
          <tr>
            <th>Lote</th>
            <th>Garita</th>
            <th>Polímero</th>
            <th className={s.num}>Peso estimado</th>
            {!compacta && <th className={s.num}>Peso auditado</th>}
            {!compacta && <th>Estado</th>}
            <th>Tiempo</th>
            <th aria-label="Abrir" />
          </tr>
        </thead>
        <tbody>
          {lotes.map((l) => {
            const c = cuando(l);
            return (
              <tr key={l.id}>
                <td>
                  <Link href={`${base}/lotes/${l.id}`} className={s.loteId}>
                    {l.seal_code ?? `#${l.id.slice(0, 8)}`}
                  </Link>
                </td>
                <td className={s.mono}>{l.node_code}</td>
                <td>
                  <ChipPolimero p={l.polymer} />
                </td>
                <td className={s.num}>{peso(l.estimated_weight_g)}</td>
                {!compacta && <td className={s.num}>{l.audited_net_weight_g != null ? peso(l.audited_net_weight_g) : "—"}</td>}
                {!compacta && (
                  <td>
                    <Insignia tono={ESTADO_LOTE[l.state]?.tono} punto>
                      {ESTADO_LOTE[l.state]?.etiqueta ?? l.state}
                    </Insignia>
                  </td>
                )}
                <td className={s.tenue}>
                  {c.t} {haceCuanto(c.v)}
                </td>
                <td>
                  <Link href={`${base}/lotes/${l.id}`} className={s.abrir} aria-label="Abrir lote">
                    <ChevronRight size={18} />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
