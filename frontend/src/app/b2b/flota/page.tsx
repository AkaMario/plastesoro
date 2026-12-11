"use client";
// Flota propia: vehículos, capacidad y conductor asignado.
import { useState } from "react";
import { Bike, Plus, Ship, Truck } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { num } from "@/lib/formato";
import type { Vehiculo } from "@/lib/tipos";
import { Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Hoja, Insignia, Selector, Tarjeta, Vacio, useAccion } from "@/components/ui";
import { useOrgId } from "@/components/b2b/piezas";
import { usePersonal } from "@/components/b2b/useNombres";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

const TIPO: Record<Vehiculo["kind"], { texto: string; icono: typeof Truck }> = {
  MOTOCARRO: { texto: "Motocarro", icono: Truck },
  FURGON: { texto: "Furgón", icono: Truck },
  CAMION: { texto: "Camión", icono: Truck },
  LANCHA: { texto: "Lancha", icono: Ship },
  BICICLETA: { texto: "Bicicleta de carga", icono: Bike },
};

export default function Flota() {
  const vehiculos = useConsulta<Vehiculo[]>("/fleet-vehicles", { cadaMs: 30000 });
  const personal = usePersonal();
  const conductores = (personal.datos ?? []).filter((u) => u.role === "DRIVER");
  const [hoja, setHoja] = useState(false);
  const lista = vehiculos.datos ?? [];
  const capacidad = lista.filter((v) => v.active).reduce((a, v) => a + v.capacity_kg, 0);

  return (
    <div className={c.pila}>
      <Encabezado
        titulo="Flota"
        sub="Con flota propia, las recolecciones de tus canecas van primero a tus conductores."
        accion={
          <Boton icono={<Plus size={17} />} onClick={() => setHoja(true)}>
            Agregar vehículo
          </Boton>
        }
      />
      <div className={c.kpis}>
        <div className={c.kpi} data-tono="info">
          <small>Vehículos activos</small>
          <strong>{num(lista.filter((v) => v.active).length)}</strong>
        </div>
        <div className={c.kpi} data-tono="exito">
          <small>Capacidad por viaje</small>
          <strong>{num(capacidad)} kg</strong>
        </div>
        <div className={c.kpi} data-tono="aviso">
          <small>Conductores</small>
          <strong>{num(conductores.length)}</strong>
        </div>
        <div className={c.kpi} data-tono="peligro">
          <small>Sin conductor</small>
          <strong>{num(lista.filter((v) => v.active && !v.driver_user_id).length)}</strong>
        </div>
      </div>
      <CajaError error={vehiculos.error} reintentar={vehiculos.recargar} />
      <Tarjeta relleno={false} className={c.tarjetaTabla}>
        {vehiculos.cargando ? (
          <div className={c.relleno}>
            <Esqueleto alto={200} />
          </div>
        ) : lista.length === 0 ? (
          <div className={c.relleno}>
            <Vacio icono={<Truck size={28} />} titulo="Aún no tienes vehículos" texto="Sin flota propia, tus recolecciones van a la red abierta de conductores." />
          </div>
        ) : (
          <div className={c.tablaCaja}>
            <table className={c.tabla}>
              <thead>
                <tr>
                  <th>Placa</th>
                  <th>Tipo</th>
                  <th className={c.num}>Capacidad</th>
                  <th>Conductor</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((v) => (
                  <FilaVehiculo key={v.id} v={v} conductores={conductores} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
      <HojaVehiculo abierta={hoja} onCerrar={() => setHoja(false)} conductores={conductores} />
    </div>
  );
}

type Persona = { id: string; full_name: string };

function FilaVehiculo({ v, conductores }: { v: Vehiculo; conductores: Persona[] }) {
  const cambiar = useAccion(
    async (cuerpo: Record<string, unknown>) => {
      await api.patch(`/fleet-vehicles/${v.id}`, cuerpo);
      mutar("/fleet-vehicles");
    },
    { ok: "Vehículo actualizado" },
  );
  const T = TIPO[v.kind];
  return (
    <tr>
      <td className={c.mono}>
        <strong>{v.plate}</strong>
      </td>
      <td>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <T.icono size={15} /> {T.texto}
        </span>
      </td>
      <td className={c.num}>{num(v.capacity_kg)} kg</td>
      <td>
        <Selector
          aria-label="Conductor"
          value={v.driver_user_id ?? ""}
          disabled={cambiar.enviando}
          onChange={(e) => cambiar.ejecutar({ driverUserId: e.target.value || null })}
          style={{ height: 36, minWidth: 180 }}
        >
          <option value="">Sin conductor</option>
          {conductores.map((d) => (
            <option key={d.id} value={d.id}>
              {d.full_name}
            </option>
          ))}
        </Selector>
      </td>
      <td>
        <button type="button" className={c.verTodo} onClick={() => cambiar.ejecutar({ active: !v.active })} title={v.active ? "Desactivar" : "Activar"}>
          <Insignia tono={v.active ? "exito" : "neutro"} punto>
            {v.active ? "Activo" : "Inactivo"}
          </Insignia>
        </button>
      </td>
    </tr>
  );
}

function HojaVehiculo({ abierta, onCerrar, conductores }: { abierta: boolean; onCerrar: () => void; conductores: Persona[] }) {
  const org = useOrgId();
  const [placa, setPlaca] = useState("");
  const [tipo, setTipo] = useState<Vehiculo["kind"]>("MOTOCARRO");
  const [cap, setCap] = useState("300");
  const [cond, setCond] = useState("");
  const crear = useAccion(
    async () => {
      await api.post("/fleet-vehicles", {
        organizationId: org,
        plate: placa.trim().toUpperCase(),
        kind: tipo,
        capacityKg: Number(cap),
        ...(cond ? { driverUserId: cond } : {}),
      });
      mutar("/fleet-vehicles");
      setPlaca("");
      onCerrar();
    },
    { ok: "Vehículo agregado" },
  );
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Agregar vehículo">
      <div className={s.form}>
        <div className={s.fila2}>
          <Campo etiqueta="Placa">
            <Entrada value={placa} onChange={(e) => setPlaca(e.target.value)} placeholder="ABC123" className={c.mono} />
          </Campo>
          <Campo etiqueta="Capacidad (kg)">
            <Entrada type="number" min={1} value={cap} onChange={(e) => setCap(e.target.value)} />
          </Campo>
        </div>
        <Campo etiqueta="Tipo">
          <Selector value={tipo} onChange={(e) => setTipo(e.target.value as Vehiculo["kind"])}>
            {Object.entries(TIPO).map(([k, t]) => (
              <option key={k} value={k}>
                {t.texto}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Conductor" ayuda="Opcional. Puedes asignarlo después.">
          <Selector value={cond} onChange={(e) => setCond(e.target.value)}>
            <option value="">Sin conductor</option>
            {conductores.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}
              </option>
            ))}
          </Selector>
        </Campo>
        <Boton ancho icono={<Plus size={17} />} disabled={placa.trim().length < 3 || !(Number(cap) > 0)} cargando={crear.enviando} onClick={() => crear.ejecutar()}>
          Agregar
        </Boton>
      </div>
    </Hoja>
  );
}
