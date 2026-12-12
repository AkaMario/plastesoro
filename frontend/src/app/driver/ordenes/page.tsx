"use client";
// Órdenes del driver: disponibles en la red abierta, las suyas activas y el historial.
import { useState } from "react";
import { ClipboardList, History, Truck } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import type { Orden } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Segmentos, Vacio } from "@/components/ui";
import { TarjetaOrden } from "@/components/driver/piezas";
import s from "@/components/driver/driver.module.css";

type Vista = "disponibles" | "mias" | "historial";

function vistaInicial(): Vista {
  if (typeof window === "undefined") return "disponibles";
  const v = new URLSearchParams(window.location.search).get("vista");
  return v === "mias" || v === "historial" ? v : "disponibles";
}

export default function Ordenes() {
  const u = useUsuario();
  const [vista, setVista] = useState<Vista>(vistaInicial);
  const abiertas = useConsulta<Orden[]>(`/pickup-orders?status=PENDING`, { cadaMs: 10000 });
  const mias = useConsulta<Orden[]>(`/pickup-orders?driverId=${u.id}`, { cadaMs: 10000 });

  const consulta = vista === "disponibles" ? abiertas : mias;
  const lista = (consulta.datos ?? []).filter((o) =>
    vista === "disponibles" ? !o.driver_user_id : vista === "mias" ? o.status === "ASSIGNED" || o.status === "IN_PROGRESS" : o.status === "DELIVERED" || o.status === "CANCELLED",
  );
  const activas = (mias.datos ?? []).filter((o) => o.status === "ASSIGNED" || o.status === "IN_PROGRESS").length;

  return (
    <div className={s.pila}>
      <Encabezado titulo="Órdenes" sub="Recolecciones de sacos sellados en las garitas" />
      <Segmentos
        etiqueta="Tipo de orden"
        valor={vista}
        onCambio={setVista}
        opciones={[
          { valor: "disponibles", texto: `Disponibles${abiertas.datos ? ` (${abiertas.datos.filter((o) => !o.driver_user_id).length})` : ""}` },
          { valor: "mias", texto: `Mías${activas ? ` (${activas})` : ""}` },
          { valor: "historial", texto: "Historial" },
        ]}
      />
      <CajaError error={consulta.error} reintentar={consulta.recargar} />
      {consulta.cargando && [1, 2, 3].map((i) => <Esqueleto key={i} alto={72} radio={18} />)}
      {consulta.datos && lista.length === 0 && (
        <Vacio
          icono={vista === "historial" ? <History size={26} /> : vista === "mias" ? <ClipboardList size={26} /> : <Truck size={26} />}
          titulo={vista === "historial" ? "Aún no tienes entregas" : vista === "mias" ? "No tienes órdenes activas" : "No hay órdenes disponibles"}
          texto={vista === "disponibles" ? "Ponte en turno desde Inicio: las nuevas órdenes aparecen aquí." : undefined}
        />
      )}
      <div className={s.listaOrdenes}>
        {lista.map((o) => (
          <TarjetaOrden key={o.id} o={o} destacada={o.status === "IN_PROGRESS"} />
        ))}
      </div>
    </div>
  );
}
