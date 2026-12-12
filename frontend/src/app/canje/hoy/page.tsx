"use client";
// Canjes de hoy del cajero: para cuadrar la caja al cierre del turno.
import { Banknote, Gift, Users } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { cop, fecha, num } from "@/lib/formato";
import type { Canje } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Tarjeta, Vacio } from "@/components/ui";
import s from "@/components/canje/canje.module.css";

export default function Hoy() {
  const u = useUsuario();
  const canjes = useConsulta<Canje[]>(`/redemptions?cashierId=${u.id}`, { cadaMs: 15000 });
  const lista = canjes.datos ?? [];
  const efectivo = lista.reduce((a, c) => a + Number(c.cash_cop), 0);
  const bonos = lista.reduce((a, c) => a + Number(c.voucher_cop), 0);
  const recibos = lista.reduce((a, c) => a + Number(c.receipts), 0);

  return (
    <div className={s.pila}>
      <Encabezado titulo="Canjes de hoy" sub="Lo que entregaste en este turno. El efectivo entregado debe cuadrar con la caja." />
      <div className={s.cifras}>
        <div>
          <Banknote size={18} />
          <small>Efectivo entregado</small>
          <strong>{cop(efectivo)}</strong>
        </div>
        <div>
          <Gift size={18} />
          <small>Bonos emitidos</small>
          <strong>{cop(bonos)}</strong>
        </div>
        <div>
          <Users size={18} />
          <small>Atenciones · recibos</small>
          <strong>
            {num(lista.length)} · {num(recibos)}
          </strong>
        </div>
      </div>
      <Tarjeta titulo="Detalle" relleno={false}>
        <CajaError error={canjes.error} reintentar={canjes.recargar} />
        {canjes.cargando ? (
          <div style={{ padding: 20 }}>
            <Esqueleto alto={160} radio={12} />
          </div>
        ) : lista.length === 0 ? (
          <Vacio titulo="Aún no hay canjes hoy" texto="Cuando cobres un recibo, aparece aquí." />
        ) : (
          <table className={s.tabla}>
            <thead>
              <tr>
                <th>Hora</th>
                <th className={s.num}>Recibos</th>
                <th className={s.num}>Efectivo</th>
                <th className={s.num}>Bono</th>
                <th>Código del bono</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.id}>
                  <td>{fecha(c.created_at)}</td>
                  <td className={s.num}>{c.receipts}</td>
                  <td className={s.num}>{Number(c.cash_cop) ? cop(c.cash_cop) : "—"}</td>
                  <td className={s.num}>{Number(c.voucher_cop) ? cop(c.voucher_cop) : "—"}</td>
                  <td className={s.mono}>{c.voucher_code ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Tarjeta>
    </div>
  );
}
