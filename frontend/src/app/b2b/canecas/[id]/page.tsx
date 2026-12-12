"use client";
// Detalle de una caneca: bloques en vivo, datos, bitácora, mantenimiento y sus lotes.
import { useState } from "react";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import Link from "next/link";
import { MapPin, MonitorSmartphone, Move, Power, Wrench } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useSesion } from "@/lib/sesion";
import { cop, fecha, haceCuanto, num } from "@/lib/formato";
import type { EventoNodo, Lote, Mantenimiento, Nodo } from "@/lib/tipos";
import { Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Hoja, Selector, Tarjeta, useAccion } from "@/components/ui";
import { TablaLotes } from "@/components/consola/piezas";
import { Bloques, InsigniaNodo, UltimaSenal } from "@/components/b2b/piezas";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <div style={{ height: 300 }} /> });

const EVENTO: Record<EventoNodo["type"], string> = {
  REAR_DOOR_OPENED: "Puerta trasera abierta",
  REAR_DOOR_DENIED: "Puerta trasera denegada",
  GATE_REJECTED: "La compuerta rechazó un objeto",
  BLOCK_SEALED: "Bloque sellado con precinto",
  BLOCK_EMPTIED: "Bloque vaciado",
  STATUS_CHANGED: "Cambio de estado",
  LOW_BATTERY: "Batería baja",
  MAINTENANCE_OPENED: "Mantenimiento abierto",
  MAINTENANCE_CLOSED: "Mantenimiento cerrado",
};

const TIPO_MANT: Record<Mantenimiento["kind"], string> = {
  PREVENTIVO: "Preventivo",
  CORRECTIVO: "Correctivo",
  BATERIA: "Batería",
  SENSOR: "Sensor",
  LIMPIEZA: "Limpieza",
  OTRO: "Otro",
};

export default function Caneca() {
  const { id } = useParams<{ id: string }>();
  const { usuario } = useSesion();
  const admin = usuario?.role !== "FLEET_OPERATOR";
  const nodo = useConsulta<Nodo & { firmware?: string; monthly_fee_cop?: number; setup_fee_cop?: number; created_at?: string }>(`/nodes/${id}`, { cadaMs: 10000 });
  const eventos = useConsulta<EventoNodo[]>(`/nodes/${id}/events?limit=15`, { cadaMs: 15000 });
  const mant = useConsulta<Mantenimiento[]>(`/nodes/${id}/maintenance`, { cadaMs: 30000 });
  const lotes = useConsulta<Lote[]>(`/lots?nodeId=${id}&limit=50`, { cadaMs: 30000 });
  const [hoja, setHoja] = useState(false);
  const [mover, setMover] = useState(false);
  const n = nodo.datos;

  const refrescar = () => {
    mutar(`/nodes/${id}`);
    mutar("/nodes?");
  };
  const activar = useAccion(
    async () => {
      await api.post(`/nodes/${id}/activate`);
      refrescar();
    },
    { ok: "Caneca activada: ya aparece en el mapa de los recicladores" },
  );
  const estado = useAccion(
    async (st: "ACTIVE" | "INACTIVE") => {
      await api.post(`/nodes/${id}/status`, { status: st });
      refrescar();
    },
    { ok: "Estado actualizado" },
  );
  const abiertos = (mant.datos ?? []).filter((m) => m.status === "OPEN");

  return (
    <div className={c.pila}>
      <Encabezado
        volver={{ href: "/b2b/canecas", texto: "Canecas" }}
        titulo={n?.name ?? "Caneca"}
        sub={n ? `${n.code} · ${n.zone_name ?? "Sin zona"}` : undefined}
        accion={n && <InsigniaNodo estado={n.status} />}
      />
      <CajaError error={nodo.error} reintentar={nodo.recargar} />
      {nodo.cargando && <Esqueleto alto={300} radio={20} />}

      {n && (
        <>
          <div className={s.cabezaNodo}>
            <Tarjeta titulo="Bloques">
              <Bloques n={n} grande />
              <p className={c.tenue} style={{ margin: "12px 0 0" }}>
                La línea marca el 80 %: ahí el bloque se sella y se pide la recolección.
              </p>
            </Tarjeta>
            <Tarjeta titulo="Datos">
              <dl className={s.datos}>
                <div>
                  <dt>Última señal</dt>
                  <dd>
                    <UltimaSenal n={n} />
                  </dd>
                </div>
                <div>
                  <dt>Multiplicador</dt>
                  <dd>×{num(Number(n.zone_multiplier))}</dd>
                </div>
                <div>
                  <dt>Activada</dt>
                  <dd>{n.activated_at ? fecha(n.activated_at, false) : "—"}</dd>
                </div>
                <div>
                  <dt>Mensualidad</dt>
                  <dd>{n.monthly_fee_cop != null ? cop(n.monthly_fee_cop) : "—"}</dd>
                </div>
                <div>
                  <dt>Firmware</dt>
                  <dd>{n.firmware ?? "—"}</dd>
                </div>
                <div>
                  <dt>Ubicación</dt>
                  <dd className={c.mono}>{n.lat != null ? `${Number(n.lat).toFixed(4)}, ${Number(n.lng).toFixed(4)}` : "—"}</dd>
                </div>
              </dl>
              <div className={s.acciones} style={{ marginTop: 16 }}>
                {admin && n.status === "PENDING_ACTIVATION" && (
                  <Boton icono={<Power size={16} />} cargando={activar.enviando} onClick={() => activar.ejecutar()}>
                    Activar (cobra la instalación)
                  </Boton>
                )}
                {admin && n.status === "INACTIVE" && (
                  <Boton variante="secundario" icono={<Power size={16} />} cargando={estado.enviando} onClick={() => estado.ejecutar("ACTIVE")}>
                    Reactivar
                  </Boton>
                )}
                {admin && n.status === "ACTIVE" && (
                  <Boton variante="fantasma" icono={<Power size={16} />} cargando={estado.enviando} onClick={() => estado.ejecutar("INACTIVE")}>
                    Desactivar
                  </Boton>
                )}
                {admin && (
                  <Boton variante="secundario" icono={<Move size={16} />} onClick={() => setMover(true)}>
                    Mover o renombrar
                  </Boton>
                )}
                <Boton variante="secundario" icono={<Wrench size={16} />} onClick={() => setHoja(true)}>
                  Abrir mantenimiento
                </Boton>
                <Link href={`/garita/${n.id}`} className={c.verTodo} target="_blank">
                  <MonitorSmartphone size={15} /> Pantalla de la garita
                </Link>
              </div>
            </Tarjeta>
          </div>

          <div className={c.columnas}>
            <Tarjeta titulo="Lotes de esta caneca" relleno={false} className={c.tarjetaTabla}>
              <TablaLotes base="/b2b" compacta lotes={lotes.datos ?? []} vacio="Esta caneca aún no tiene lotes." />
            </Tarjeta>
            <div className={c.lado}>
              {(abiertos.length > 0 || (mant.datos ?? []).length > 0) && (
                <Tarjeta titulo="Mantenimiento">
                  <div className={c.pila} style={{ gap: 8 }}>
                    {(mant.datos ?? []).slice(0, 4).map((m) => (
                      <FilaMantenimiento key={m.id} m={m} />
                    ))}
                  </div>
                </Tarjeta>
              )}
              <Tarjeta titulo="Bitácora">
                {eventos.datos?.length === 0 && <p className={c.tenue}>Sin eventos.</p>}
                <ul className={s.eventos}>
                  {(eventos.datos ?? []).map((e) => (
                    <li key={e.id}>
                      <span>{EVENTO[e.type] ?? e.type}</span>
                      <small>{haceCuanto(e.created_at)}</small>
                    </li>
                  ))}
                </ul>
              </Tarjeta>
            </div>
          </div>
          <HojaMantenimiento abierta={hoja} onCerrar={() => setHoja(false)} nodoId={n.id} />
          {mover && <HojaMover onCerrar={() => setMover(false)} n={n} />}
        </>
      )}
    </div>
  );
}

function FilaMantenimiento({ m }: { m: Mantenimiento }) {
  const [resolucion, setResolucion] = useState("");
  const cerrar = useAccion(
    async () => {
      await api.post(`/nodes/maintenance/${m.id}/close`, { resolution: resolucion.trim(), reactivate: true });
      mutar(`/nodes/${m.node_id}`);
    },
    { ok: "Mantenimiento cerrado y caneca reactivada" },
  );
  return (
    <div className={s.mant} data-hecho={m.status === "DONE" || undefined}>
      <strong>
        {TIPO_MANT[m.kind]} · {m.status === "OPEN" ? "abierto" : "cerrado"}
      </strong>
      <small>
        {m.description} · {haceCuanto(m.opened_at)}
      </small>
      {m.resolution && <small>Resolución: {m.resolution}</small>}
      {m.status === "OPEN" && (
        <>
          <input className={s.textarea} value={resolucion} onChange={(e) => setResolucion(e.target.value)} placeholder="¿Qué se hizo?" aria-label="Resolución" />
          <Boton tamano="chico" variante="secundario" disabled={resolucion.trim().length < 3} cargando={cerrar.enviando} onClick={() => cerrar.ejecutar()}>
            Cerrar y reactivar
          </Boton>
        </>
      )}
    </div>
  );
}

function HojaMantenimiento({ abierta, onCerrar, nodoId }: { abierta: boolean; onCerrar: () => void; nodoId: string }) {
  const [tipo, setTipo] = useState<Mantenimiento["kind"]>("PREVENTIVO");
  const [desc, setDesc] = useState("");
  const [pausar, setPausar] = useState(true);
  const abrir = useAccion(
    async () => {
      await api.post(`/nodes/${nodoId}/maintenance`, { kind: tipo, description: desc.trim(), setMaintenanceStatus: pausar });
      mutar(`/nodes/${nodoId}`);
      setDesc("");
      onCerrar();
    },
    { ok: "Mantenimiento abierto" },
  );
  return (
    <Hoja abierta={abierta} onCerrar={onCerrar} titulo="Abrir mantenimiento">
      <div className={s.form}>
        <Campo etiqueta="Tipo">
          <Selector value={tipo} onChange={(e) => setTipo(e.target.value as Mantenimiento["kind"])}>
            {Object.entries(TIPO_MANT).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo etiqueta="Descripción">
          <textarea className={s.textarea} rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Ej. el sensor del bloque 2 no reporta" />
        </Campo>
        <label className={s.check}>
          <input type="checkbox" checked={pausar} onChange={(e) => setPausar(e.target.checked)} />
          Poner la caneca en mantenimiento (deja de recibir plástico)
        </label>
        <Boton ancho icono={<Wrench size={17} />} disabled={desc.trim().length < 3} cargando={abrir.enviando} onClick={() => abrir.ejecutar()}>
          Abrir mantenimiento
        </Boton>
      </div>
    </Hoja>
  );
}

/** Mover o renombrar la garita. La zona (y su multiplicador) se recalcula sola con el punto nuevo. */
function HojaMover({ onCerrar, n }: { onCerrar: () => void; n: Nodo }) {
  const inicial = { lat: Number(n.lat), lng: Number(n.lng) };
  const [pos, setPos] = useState(inicial);
  const [nombre, setNombre] = useState(n.name);
  const [motivo, setMotivo] = useState("");
  const movida = Math.abs(pos.lat - inicial.lat) > 1e-6 || Math.abs(pos.lng - inicial.lng) > 1e-6;
  const renombrada = nombre.trim() !== n.name && nombre.trim().length >= 2;
  const guardar = useAccion(
    async () => {
      await api.patch(`/nodes/${n.id}`, {
        ...(renombrada ? { name: nombre.trim() } : {}),
        ...(movida ? { lat: pos.lat, lng: pos.lng } : {}),
        ...(motivo.trim().length >= 3 ? { reason: motivo.trim() } : {}),
      });
      mutar(`/nodes/${n.id}`);
      mutar("/nodes?");
      onCerrar();
    },
    { ok: "Caneca actualizada: la zona se recalculó con la nueva ubicación" },
  );
  return (
    <Hoja abierta onCerrar={onCerrar} titulo="Mover o renombrar">
      <div className={s.form}>
        <div style={{ height: 300, borderRadius: 14, overflow: "hidden" }}>
          <Mapa puntos={[{ id: n.id, lat: pos.lat, lng: pos.lng, html: "<span>●</span>", activo: true }]} alClic={setPos} />
        </div>
        <Campo etiqueta="Ubicación" ayuda="Toca el mapa para elegir el punto nuevo.">
          <span className={c.mono} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <MapPin size={15} /> {pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}
          </span>
        </Campo>
        <Campo etiqueta="Nombre">
          <Entrada value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </Campo>
        <Campo etiqueta="Motivo (queda en la bitácora)">
          <Entrada value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. la junta del barrio pidió moverla al parque" />
        </Campo>
        <p className={c.tenue} style={{ margin: 0 }}>
          No se puede mover si tiene una recolección pendiente: el driver la busca en la ubicación actual.
        </p>
        <Boton ancho icono={<Move size={17} />} disabled={!movida && !renombrada} cargando={guardar.enviando} onClick={() => guardar.ejecutar()}>
          Guardar cambios
        </Boton>
      </div>
    </Hoja>
  );
}
