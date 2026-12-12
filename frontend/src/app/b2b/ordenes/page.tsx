"use client";
// Recolecciones: órdenes que salen cuando un bloque se sella. Flota propia o red abierta de conductores.
import { useState } from "react";
import { Ban, Route, Truck } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { ESTADO_ORDEN, fecha, haceCuanto, num } from "@/lib/formato";
import type { EstadoOrden, Nodo, Orden } from "@/lib/tipos";
import { Boton, CajaError, Encabezado, Esqueleto, Insignia, Segmentos, Tarjeta, useAccion } from "@/components/ui";
import { useCanecas } from "@/components/b2b/piezas";
import { useNombres } from "@/components/b2b/useNombres";
import c from "@/components/consola/consola.module.css";

type Vista = "activas" | "DELIVERED" | "CANCELLED";
const ACTIVAS: EstadoOrden[] = ["PENDING", "ASSIGNED", "IN_PROGRESS"];

export default function Recolecciones() {
  const [vista, setVista] = useState<Vista>("activas");
  const ordenes = useConsulta<Orden[]>("/pickup-orders", { cadaMs: 10000 });
  const canecas = useCanecas(60000);
  const nombre = useNombres();
  const codigos = new Map((canecas.datos ?? []).map((n: Nodo) => [n.id, n.code]));
  const lista = (ordenes.datos ?? []).filter((o) => (vista === "activas" ? ACTIVAS.includes(o.status) : o.status === vista));
  const conteo = (ordenes.datos ?? []).filter((o) => ACTIVAS.includes(o.status)).length;

  const despacharTodo = useAccion(
    async () => {
      await api.post("/logistics/dispatch", {});
      mutar("/pickup-orders");
    },
    { ok: "Despacho lanzado para los sacos pendientes" },
  );

  return (
    <div className={c.pila}>
      <Encabezado
        titulo="Recolecciones"
        sub="Cuando un bloque llega al 80 % se sella y sale una orden. Si usas flota propia va a tus conductores; si no, a la red abierta."
        accion={
          <Boton variante="secundario" icono={<Truck size={17} />} cargando={despacharTodo.enviando} onClick={() => despacharTodo.ejecutar()}>
            Despachar pendientes
          </Boton>
        }
      />
      <div className={c.filtros}>
        <Segmentos
          etiqueta="Estado"
          valor={vista}
          onCambio={setVista}
          opciones={[
            { valor: "activas", texto: `Activas${conteo ? ` · ${conteo}` : ""}` },
            { valor: "DELIVERED", texto: "Entregadas" },
            { valor: "CANCELLED", texto: "Canceladas" },
          ]}
        />
      </div>
      <CajaError error={ordenes.error} reintentar={ordenes.recargar} />
      <Tarjeta relleno={false} className={c.tarjetaTabla}>
        {ordenes.cargando ? (
          <div className={c.relleno}>
            <Esqueleto alto={220} />
          </div>
        ) : (
          <div className={c.tablaCaja}>
            <table className={c.tabla}>
              <thead>
                <tr>
                  <th>Orden</th>
                  <th>Canecas</th>
                  <th>Canal</th>
                  <th>Conductor</th>
                  <th>Estado</th>
                  <th>Creada</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {lista.map((o) => (
                  <tr key={o.id}>
                    <td className={c.mono}>#{o.id.slice(-6).toUpperCase()}</td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <Route size={14} /> {o.node_ids.map((n) => codigos.get(n) ?? n.slice(0, 6)).join(" → ")}
                      </span>
                    </td>
                    <td className={c.tenue}>{o.channel === "OWN_FLEET" ? "Flota propia" : "Red abierta"}</td>
                    <td>{nombre(o.driver_user_id) ?? <span className={c.tenue}>Sin asignar</span>}</td>
                    <td>
                      <Insignia tono={ESTADO_ORDEN[o.status]?.tono} punto>
                        {ESTADO_ORDEN[o.status]?.etiqueta}
                      </Insignia>
                    </td>
                    <td className={c.tenue} title={fecha(o.created_at)}>
                      {haceCuanto(o.created_at)}
                    </td>
                    <td>{(o.status === "PENDING" || o.status === "ASSIGNED") && <Cancelar id={o.id} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lista.length === 0 && <p className={c.tablaVacia}>{vista === "activas" ? "No hay recolecciones en curso." : `No hay órdenes ${vista === "DELIVERED" ? "entregadas" : "canceladas"}.`}</p>}
          </div>
        )}
      </Tarjeta>
      {ordenes.datos && <span className={c.tenue}>{num(ordenes.datos.length)} órdenes en total</span>}
    </div>
  );
}

function Cancelar({ id }: { id: string }) {
  const [seguro, setSeguro] = useState(false);
  const cancelar = useAccion(
    async () => {
      await api.post(`/pickup-orders/${id}/cancel`);
      mutar("/pickup-orders");
    },
    { ok: "Orden cancelada" },
  );
  if (!seguro)
    return (
      <Boton tamano="chico" variante="fantasma" icono={<Ban size={14} />} onClick={() => setSeguro(true)}>
        Cancelar
      </Boton>
    );
  return (
    <Boton tamano="chico" variante="peligro" cargando={cancelar.enviando} onClick={() => cancelar.ejecutar()}>
      ¿Seguro?
    </Boton>
  );
}
