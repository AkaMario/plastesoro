"use client";
// Dónde se cobra y dónde se usan los bonos: para orientar a quien llega con un recibo.
import { Encabezado } from "@/components/ui";
import MapaCanje from "@/components/canje/MapaCanje";
import s from "@/components/canje/canje.module.css";

export default function Puntos() {
  return (
    <div className={s.pila}>
      <Encabezado titulo="Puntos de canje y comercios aliados" sub="Los recibos se cobran en cualquier punto de canje. Los bonos se usan en los comercios aliados." />
      <MapaCanje inicial="todos" />
    </div>
  );
}
