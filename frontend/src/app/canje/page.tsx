"use client";
// Cobrar recibos: la persona entrega uno o varios recibos impresos, el cajero los escanea, revisa el
// total y confirma. Los de efectivo se pagan en caja; los de bono salen en un solo bono impreso.
// Todo o nada: si un recibo no sirve, la API no cobra ninguno.
import { useState } from "react";
import { Banknote, Gift, Printer, ReceiptText, RotateCcw, Trash2 } from "lucide-react";
import { api, mensajeDe } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { cop, fecha, peso } from "@/lib/formato";
import type { Comercio, Recibo, ResultadoCanje } from "@/lib/tipos";
import { Boton, Encabezado, Insignia, Tarjeta, Vacio, useAccion } from "@/components/ui";
import Escaner from "@/components/canje/Escaner";
import TiqueteBono from "@/components/recibo/TiqueteBono";
import s from "@/components/canje/canje.module.css";

type Item = { codigo: string; recibo?: Recibo; error?: string };

const MOTIVO: Record<Recibo["status"], string> = {
  OPEN: "Aún no se ha impreso",
  ISSUED: "",
  REDEEMED: "Ya fue cobrado",
  EXPIRED: "Vencido (más de 20 días)",
};

export default function Cobrar() {
  const u = useUsuario();
  const [items, setItems] = useState<Item[]>([]);
  const [hecho, setHecho] = useState<ResultadoCanje | null>(null);
  const aliados = useConsulta<Comercio[]>("/merchants");

  async function agregar(codigo: string) {
    if (items.some((i) => i.codigo === codigo)) return;
    setItems((xs) => [...xs, { codigo }]);
    try {
      const recibo = await api.get<Recibo>(`/receipts/${codigo}`);
      setItems((xs) => xs.map((i) => (i.codigo === codigo ? { codigo, recibo, error: recibo.redeemable ? undefined : MOTIVO[recibo.status] } : i)));
    } catch (e) {
      setItems((xs) => xs.map((i) => (i.codigo === codigo ? { codigo, error: mensajeDe(e) } : i)));
    }
  }

  const validos = items.filter((i) => i.recibo && !i.error);
  const efectivo = validos.filter((i) => i.recibo!.choice !== "VOUCHER").reduce((a, i) => a + i.recibo!.payoutCop, 0);
  const bono = validos.filter((i) => i.recibo!.choice === "VOUCHER").reduce((a, i) => a + i.recibo!.payoutCop, 0);
  const pendientes = items.some((i) => !i.recibo && !i.error);
  const conError = items.some((i) => i.error);

  const cobrar = useAccion(async () => {
    const r = await api.post<ResultadoCanje>("/receipts/redeem", {
      codes: validos.map((i) => i.codigo),
      // Con login la API toma cajero y punto del token; en modo demo van explícitos.
      cashierId: u.id,
      pointId: u.redemption_point_id ?? undefined,
    });
    setHecho(r);
    setItems([]);
    mutar(`/redemptions?cashierId=${u.id}`);
    return r;
  });

  if (hecho) {
    return (
      <div className={s.pila}>
        <Encabezado titulo="Canje registrado" sub={`${hecho.receipts.length} ${hecho.receipts.length === 1 ? "recibo cobrado" : "recibos cobrados"} · ${fecha(hecho.redemption.created_at)}`} />
        <div className={s.resultado}>
          <div className={s.entregar}>
            {hecho.cashCop > 0 && (
              <div className={s.monto} data-tipo="efectivo">
                <Banknote size={30} />
                <small>Entrega en efectivo</small>
                <strong>{cop(hecho.cashCop)}</strong>
              </div>
            )}
            {hecho.voucher && (
              <div className={s.monto} data-tipo="bono">
                <Gift size={30} />
                <small>Bono impreso (vale 20 % más)</small>
                <strong>{cop(hecho.voucher.valueCop)}</strong>
              </div>
            )}
            <div className={s.acciones}>
              {hecho.voucher && (
                <Boton variante="secundario" icono={<Printer size={16} />} onClick={() => window.print()}>
                  Imprimir bono
                </Boton>
              )}
              <Boton icono={<RotateCcw size={16} />} onClick={() => setHecho(null)}>
                Siguiente persona
              </Boton>
            </div>
          </div>
          {hecho.voucher && (
            <div className={s.imprimible}>
              <TiqueteBono codigo={hecho.voucher.code} valorCop={hecho.voucher.valueCop} vence={hecho.voucher.expiresAt} aliados={aliados.datos ?? []} />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={s.pila}>
      <Encabezado titulo="Cobrar recibos" sub="Escanea el código de barras de cada recibo (o digítalo). Puedes juntar varios recibos de la misma persona." />
      <div className={s.columnas}>
        <Tarjeta titulo="Recibos de esta persona">
          <Escaner onCodigo={agregar} prefijos="R" placeholder="R-XXXX-XXXX" />
          {items.length === 0 ? (
            <Vacio icono={<ReceiptText size={26} />} titulo="Sin recibos todavía" texto="Pasa el lector por el código de barras del recibo." />
          ) : (
            <ul className={s.items}>
              {items.map((i) => (
                <li key={i.codigo} data-error={!!i.error || undefined}>
                  <span className={s.codigo}>{i.codigo}</span>
                  {i.recibo ? (
                    <span className={s.detalle}>
                      {i.recibo.nodeCode} · {i.recibo.depositsCount} envases · {peso(i.recibo.weightG)}
                      <small>Vence {fecha(i.recibo.expiresAt, false)}</small>
                    </span>
                  ) : (
                    <span className={s.detalle}>{i.error ? "" : "Consultando…"}</span>
                  )}
                  {i.error ? (
                    <Insignia tono="peligro">{i.error}</Insignia>
                  ) : i.recibo ? (
                    <Insignia tono={i.recibo.choice === "VOUCHER" ? "aviso" : "exito"}>{i.recibo.choice === "VOUCHER" ? "Bono" : "Efectivo"}</Insignia>
                  ) : null}
                  <b>{i.recibo && !i.error ? cop(i.recibo.payoutCop) : "—"}</b>
                  <button type="button" className={s.quitar} onClick={() => setItems((xs) => xs.filter((x) => x.codigo !== i.codigo))} aria-label={`Quitar ${i.codigo}`}>
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        <Tarjeta titulo="Total a entregar" className={s.total}>
          <dl>
            <div>
              <dt>
                <Banknote size={16} /> Efectivo
              </dt>
              <dd>{cop(efectivo)}</dd>
            </div>
            <div>
              <dt>
                <Gift size={16} /> Bono (+20 %)
              </dt>
              <dd>{cop(bono)}</dd>
            </div>
          </dl>
          {conError && <p className={s.aviso}>Quita los recibos marcados en rojo: no se pueden cobrar.</p>}
          <Boton ancho tamano="grande" cargando={cobrar.enviando} disabled={!validos.length || conError || pendientes} onClick={() => cobrar.ejecutar()}>
            Cobrar {validos.length || ""} {validos.length === 1 ? "recibo" : "recibos"}
          </Boton>
          <p className={s.ayuda}>Verifica que el recibo sea original y esté completo. Cada recibo se cobra una sola vez.</p>
        </Tarjeta>
      </div>
    </div>
  );
}
