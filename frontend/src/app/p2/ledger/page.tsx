"use client";
// Integridad del ledger: la API recalcula la cadena de hashes de todos los asientos (doble entrada,
// append-only). Si alguien editara un movimiento en la base, aquí se vería dónde se rompió.
import { Link2, Link2Off, RefreshCw } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { num } from "@/lib/formato";
import type { VerificacionLedger } from "@/lib/tipos";
import { Boton, CajaError, Encabezado, Esqueleto } from "@/components/ui";
import s from "@/components/consola/consola.module.css";

export default function Ledger() {
  const v = useConsulta<VerificacionLedger>("/ledger/verify");
  const d = v.datos;
  return (
    <div className={s.pila}>
      <Encabezado
        titulo="Integridad del ledger"
        sub="Cada movimiento de dinero guarda el hash del anterior. Si un asiento cambia, la cadena se rompe y se ve aquí."
        accion={
          <Boton variante="secundario" icono={<RefreshCw size={16} />} cargando={v.cargando} onClick={() => v.recargar()}>
            Verificar de nuevo
          </Boton>
        }
      />
      <CajaError error={v.error} reintentar={v.recargar} />
      {!d && !v.error && <Esqueleto alto={220} radio={24} />}
      {d && (
        <section className={s.cadena} data-ok={d.ok || undefined}>
          <span className={s.cadenaIcono}>{d.ok ? <Link2 size={40} /> : <Link2Off size={40} />}</span>
          <h2>{d.ok ? "Cadena íntegra" : "Cadena rota"}</h2>
          <p>
            {num(d.transactions)} asientos verificados.
            {d.ok ? " Todos cuadran (suman cero) y cada hash coincide con el anterior." : ` Falla en el asiento ${d.brokenAt.seq}: ${d.brokenAt.problem}.`}
          </p>
          {d.ok && <code>{d.lastHash ? `último hash · ${d.lastHash.slice(0, 24)}…` : "sin asientos aún"}</code>}
          <div className={s.eslabones} aria-hidden>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} data-roto={(!d.ok && i === 5) || undefined} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
