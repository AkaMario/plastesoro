"use client";
// Recibir un bono: el cliente entrega el bono impreso, el comercio lo escanea, ve el valor y confirma.
// Plastesoro le paga al comercio el valor base; el 20 % extra lo pone el comercio como aliado.
import { useState } from "react";
import { CheckCircle2, Gift, RotateCcw, XCircle } from "lucide-react";
import { api, mensajeDe } from "@/lib/api";
import { mutar } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { cop, fecha } from "@/lib/formato";
import type { Bono } from "@/lib/tipos";
import { Boton, Encabezado, Tarjeta, useAccion } from "@/components/ui";
import Escaner from "@/components/canje/Escaner";
import s from "@/components/canje/canje.module.css";

const MOTIVO: Record<Bono["status"], string> = { ISSUED: "", REDEEMED: "Este bono ya fue usado", EXPIRED: "Este bono está vencido" };

export default function Recibir() {
  const u = useUsuario();
  const [bono, setBono] = useState<Bono | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<Bono | null>(null);

  async function consultar(codigo: string) {
    setListo(null);
    setError(null);
    try {
      setBono(await api.get<Bono>(`/vouchers/${codigo}`));
    } catch (e) {
      setBono(null);
      setError(mensajeDe(e));
    }
  }

  const recibir = useAccion(async () => {
    if (!bono) return;
    const r = await api.post<Bono>(`/vouchers/${bono.code}/redeem`, { merchantId: u.merchant_id ?? undefined });
    setListo(r);
    setBono(null);
    mutar(`/vouchers?merchantId=${u.merchant_id ?? ""}`);
    return r;
  });

  return (
    <div className={s.pila}>
      <Encabezado titulo="Recibir bono" sub="Escanea o digita el código del bono (B-XXXX-XXXX)." />
      <Tarjeta>
        <Escaner onCodigo={consultar} prefijos="B" placeholder="B-XXXX-XXXX" />
        {error && (
          <div className={s.monto} data-tipo="error">
            <XCircle size={28} />
            <strong style={{ fontSize: 22 }}>{error}</strong>
          </div>
        )}
        {listo && (
          <div className={s.monto}>
            <CheckCircle2 size={30} />
            <small>Bono recibido · {fecha(listo.redeemedAt)}</small>
            <strong>{cop(listo.valueCop)}</strong>
            <small>Entrega al cliente productos por este valor.</small>
            <Boton variante="secundario" icono={<RotateCcw size={16} />} onClick={() => setListo(null)}>
              Otro bono
            </Boton>
          </div>
        )}
        {bono && (
          <div className={s.monto} data-tipo={bono.redeemable ? "bono" : "error"}>
            <Gift size={30} />
            <small>
              {bono.code} · vence {fecha(bono.expiresAt, false)}
            </small>
            <strong>{cop(bono.valueCop)}</strong>
            {bono.redeemable ? (
              <Boton tamano="grande" ancho cargando={recibir.enviando} onClick={() => recibir.ejecutar()}>
                Recibir bono por {cop(bono.valueCop)}
              </Boton>
            ) : (
              <small>
                <b>{MOTIVO[bono.status]}</b>
                {bono.merchantName ? ` en ${bono.merchantName}` : ""}
              </small>
            )}
          </div>
        )}
      </Tarjeta>
    </div>
  );
}
