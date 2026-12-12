"use client";
// Detalle de una orden: mapa con las paradas, puerta trasera, precintos y entrega.
import { useParams } from "next/navigation";
import { useConsulta } from "@/lib/consulta";
import type { DetalleOrden } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto } from "@/components/ui";
import { Ruta } from "@/components/driver/piezas";
import s from "@/components/driver/driver.module.css";

export default function Pagina() {
  const { id } = useParams<{ id: string }>();
  const orden = useConsulta<DetalleOrden>(`/pickup-orders/${id}`, { cadaMs: 8000 });
  return (
    <div className={s.pila}>
      <Encabezado titulo="Orden de recolección" volver={{ href: "/driver/ordenes", texto: "Órdenes" }} />
      <CajaError error={orden.error} reintentar={orden.recargar} />
      {orden.cargando && <Esqueleto alto={420} radio={22} />}
      {orden.datos && <Ruta orden={orden.datos} />}
    </div>
  );
}
