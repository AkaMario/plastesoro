"use client";
import { Encabezado } from "@/components/ui";
import MapaCanje from "@/components/canje/MapaCanje";
import s from "@/components/canje/canje.module.css";

export default function MapaAliado() {
  return (
    <div className={s.pila}>
      <Encabezado titulo="Red de canje" sub="Dónde cobran los recicladores y qué otros comercios reciben bonos." />
      <MapaCanje inicial="todos" />
    </div>
  );
}
