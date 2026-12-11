"use client";
// Lista de lotes por estado, compartida por el Punto 2 y la empresa (cada una con sus pestañas).
import { useState } from "react";
import { useConsulta } from "@/lib/consulta";
import type { EstadoLote, Lote } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Segmentos, Tarjeta } from "@/components/ui";
import { TablaLotes } from "./piezas";
import s from "./consola.module.css";

export type VistaLotes = { valor: EstadoLote; texto: string; vacio: string };

function estadoInicial(vistas: VistaLotes[]): EstadoLote {
  if (typeof window === "undefined") return vistas[0].valor;
  const e = new URLSearchParams(window.location.search).get("estado");
  return vistas.some((v) => v.valor === e) ? (e as EstadoLote) : vistas[0].valor;
}

export default function ListaLotes({ base, vistas, sub }: { base: string; vistas: VistaLotes[]; sub: string }) {
  const [estado, setEstado] = useState<EstadoLote>(() => estadoInicial(vistas));
  const lotes = useConsulta<Lote[]>(`/lots?state=${estado}&limit=200`, { cadaMs: 10000 });
  const vista = vistas.find((v) => v.valor === estado)!;

  function cambiar(e: EstadoLote) {
    setEstado(e);
    window.history.replaceState(null, "", `${base}/lotes?estado=${e}`);
  }

  return (
    <div className={s.pila}>
      <Encabezado titulo="Lotes" sub={sub} />
      <div className={s.filtros}>
        <Segmentos etiqueta="Estado del lote" valor={estado} onCambio={cambiar} opciones={vistas.map(({ valor, texto }) => ({ valor, texto }))} />
        {lotes.datos && <span className={s.tenue}>{lotes.datos.length} lotes</span>}
      </div>
      <Tarjeta relleno={false} className={s.tarjetaTabla}>
        <CajaError error={lotes.error} reintentar={lotes.recargar} />
        {lotes.cargando ? (
          <div className={s.relleno}>
            <Esqueleto alto={260} radio={12} />
          </div>
        ) : (
          <TablaLotes base={base} lotes={lotes.datos ?? []} vacio={vista.vacio} />
        )}
      </Tarjeta>
    </div>
  );
}
