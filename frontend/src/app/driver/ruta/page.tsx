"use client";
// La ruta en curso del driver (botón central). Si no hay ninguna, invita a tomar una orden.
import { Route } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import type { DetalleOrden, Orden } from "@/lib/tipos";
import { BotonLink, CajaError, Encabezado, Esqueleto, Vacio } from "@/components/ui";
import { Ruta } from "@/components/driver/piezas";
import s from "@/components/driver/driver.module.css";

export default function Pagina() {
  const u = useUsuario();
  const mias = useConsulta<Orden[]>(`/pickup-orders?driverId=${u.id}`, { cadaMs: 10000 });
  const enCurso = (mias.datos ?? []).find((o) => o.status === "IN_PROGRESS") ?? (mias.datos ?? []).find((o) => o.status === "ASSIGNED");
  const orden = useConsulta<DetalleOrden>(enCurso ? `/pickup-orders/${enCurso.id}` : null, { cadaMs: 8000 });

  return (
    <div className={s.pila}>
      <Encabezado titulo="Mi ruta" sub={enCurso ? "Sigue las paradas en orden" : undefined} />
      <CajaError error={mias.error ?? orden.error} reintentar={mias.recargar} />
      {(mias.cargando || (enCurso && orden.cargando)) && <Esqueleto alto={420} radio={22} />}
      {mias.datos && !enCurso && (
        <Vacio icono={<Route size={26} />} titulo="No tienes una ruta en curso" texto="Toma una orden disponible para empezar a recoger.">
          <BotonLink href="/driver/ordenes">Ver órdenes</BotonLink>
        </Vacio>
      )}
      {orden.datos && <Ruta orden={orden.datos} />}
    </div>
  );
}
