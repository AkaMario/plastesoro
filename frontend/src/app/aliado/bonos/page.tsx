"use client";
// Bonos que recibió el comercio: Plastesoro le liquida el valor base de cada uno.
import { useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { cop, fecha } from "@/lib/formato";
import type { BonoFila } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Lista, Fila, Vacio } from "@/components/ui";
import s from "@/components/canje/canje.module.css";

export default function Bonos() {
  const u = useUsuario();
  const bonos = useConsulta<BonoFila[]>(`/vouchers?merchantId=${u.merchant_id ?? ""}`, { cadaMs: 20000 });
  const lista = (bonos.datos ?? []).filter((b) => b.status === "REDEEMED");
  const base = lista.reduce((a, b) => a + Number(b.base_cop), 0);
  const valor = lista.reduce((a, b) => a + Number(b.value_cop), 0);

  return (
    <div className={s.pila}>
      <Encabezado titulo="Bonos recibidos" sub={`Plastesoro te paga ${cop(base)} por ${lista.length} bonos (valor entregado ${cop(valor)}).`} />
      <CajaError error={bonos.error} reintentar={bonos.recargar} />
      {bonos.cargando ? (
        <Esqueleto alto={200} radio={14} />
      ) : lista.length === 0 ? (
        <Vacio titulo="Aún no recibes bonos" texto="Cuando recibas uno, aparece aquí." />
      ) : (
        <Lista>
          {lista.map((b) => (
            <Fila key={b.id} titulo={<span className={s.mono}>{b.code}</span>} sub={fecha(b.redeemed_at)} derecha={<b>{cop(b.value_cop)}</b>} />
          ))}
        </Lista>
      )}
    </div>
  );
}
