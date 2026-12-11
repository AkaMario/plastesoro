"use client";
// Canecas de la empresa: mapa con su llenado y tabla con estado, zona, bloques y última señal.
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { useSesion } from "@/lib/sesion";
import { num } from "@/lib/formato";
import { BotonLink, CajaError, Encabezado, Esqueleto, Segmentos, Tarjeta } from "@/components/ui";
import { Bloques, InsigniaNodo, UltimaSenal, puntoCaneca, useCanecas } from "@/components/b2b/piezas";
import type { Nodo } from "@/lib/tipos";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <div className={`${s.mapa} ${s.mapaChico}`} /> });

type Filtro = "todas" | Nodo["status"];

export default function Canecas() {
  const { usuario } = useSesion();
  const canecas = useCanecas(15000);
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [activa, setActiva] = useState<string | null>(null);
  const lista = (canecas.datos ?? []).filter((n) => filtro === "todas" || n.status === filtro);

  return (
    <div className={c.pila}>
      <Encabezado
        titulo="Canecas"
        sub="El llenado se actualiza solo. Al 80 % un bloque se sella con precinto y se despacha la recolección."
        accion={
          usuario?.role !== "FLEET_OPERATOR" && (
            <BotonLink href="/b2b/canecas/nueva" icono={<Plus size={17} />}>
              Nueva caneca
            </BotonLink>
          )
        }
      />
      <div className={`${s.mapa} ${s.mapaChico}`}>
        <Mapa puntos={lista.map((n) => puntoCaneca(n, n.id === activa)).filter((p) => p !== null)} onPunto={setActiva} encuadrar />
      </div>
      <div className={c.filtros}>
        <Segmentos
          etiqueta="Estado"
          valor={filtro}
          onCambio={setFiltro}
          opciones={[
            { valor: "todas", texto: "Todas" },
            { valor: "ACTIVE", texto: "Activas" },
            { valor: "MAINTENANCE", texto: "Mantenimiento" },
            { valor: "PENDING_ACTIVATION", texto: "Por activar" },
          ]}
        />
        {canecas.datos && <span className={c.tenue}>{num(lista.length)} canecas</span>}
      </div>
      <CajaError error={canecas.error} reintentar={canecas.recargar} />
      <Tarjeta relleno={false} className={c.tarjetaTabla}>
        {canecas.cargando ? (
          <div className={c.relleno}>
            <Esqueleto alto={240} />
          </div>
        ) : (
          <div className={c.tablaCaja}>
            <table className={c.tabla}>
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Nombre</th>
                  <th>Zona</th>
                  <th>Bloques</th>
                  <th>Estado</th>
                  <th>Última señal</th>
                  <th aria-label="Abrir" />
                </tr>
              </thead>
              <tbody>
                {lista.map((n) => (
                  <tr key={n.id}>
                    <td>
                      <Link href={`/b2b/canecas/${n.id}`} className={c.loteId}>
                        {n.code}
                      </Link>
                    </td>
                    <td>{n.name}</td>
                    <td className={c.tenue}>
                      {n.zone_name ?? "Sin zona"}
                      {Number(n.zone_multiplier) > 1 && ` · ×${num(Number(n.zone_multiplier))}`}
                    </td>
                    <td>
                      <Bloques n={n} />
                    </td>
                    <td>
                      <InsigniaNodo estado={n.status} />
                    </td>
                    <td>
                      <UltimaSenal n={n} />
                    </td>
                    <td>
                      <Link href={`/b2b/canecas/${n.id}`} className={c.abrir} aria-label="Abrir caneca">
                        <ChevronRight size={18} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lista.length === 0 && <p className={c.tablaVacia}>No hay canecas con este estado.</p>}
          </div>
        )}
      </Tarjeta>
    </div>
  );
}
