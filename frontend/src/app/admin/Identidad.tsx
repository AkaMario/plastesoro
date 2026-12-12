"use client";

import { useState } from "react";
import { Boton, Campo, Encabezado, Selector, Tarjeta, useAccion } from "@/components/ui";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { cop, fecha, ROL_NOMBRE } from "@/lib/formato";
import { useSesion } from "@/lib/sesion";
import type { Organizacion, Rol, Usuario } from "@/lib/tipos";
import { Lectura, Tabla } from "./piezas";
import s from "./admin.module.css";

type EventoConfianza = { id: string; delta: number; score_after: number; reason: string; created_at: string };

const MOTIVOS: Record<string, string> = {
  INITIAL: "Puntaje inicial",
  LOT_SETTLED: "Lote liquidado",
  LOT_REJECTED_OFFENDER: "Depósito infractor",
  LOT_REJECTED_SHARED: "Rechazo del lote",
  MANUAL: "Ajuste manual",
};

export default function Identidad() {
  const organizaciones = useConsulta<(Organizacion & { is_platform: boolean })[]>("/organizations");
  const usuarios = useConsulta<Usuario[]>("/users");
  const [seleccion, setSeleccion] = useState("");
  const persona = usuarios.datos?.find((u) => u.id === seleccion);

  return (
    <div className={s.pila}>
      <Encabezado titulo="Organizaciones y usuarios" />
      <Tarjeta titulo="Organizaciones">
        <Lectura consulta={organizaciones}>{(datos) => datos.length ? (
          <Tabla columnas={["Organización", "NIT", "Flota", "Precio por kg"]}>
            {datos.map((o) => (
              <tr key={o.id}><td>{o.name}{o.is_platform && " · Plataforma"}</td><td>{o.nit ?? "—"}</td>
                <td>{o.uses_own_fleet ? "Propia" : "Red abierta"}</td><td>{cop(o.price_per_kg_cop)}</td></tr>
            ))}
          </Tabla>
        ) : <p>No hay organizaciones registradas.</p>}</Lectura>
      </Tarjeta>
      <Tarjeta titulo="Usuarios">
        <Lectura consulta={usuarios}>{(datos) => datos.length ? (
          <Tabla columnas={["Usuario", "Organización", "Rol", "Confianza", "Gestión"]}>
            {datos.map((u) => (
              <tr key={u.id}>
                <td>{u.full_name}</td>
                <td>{organizaciones.datos?.find((o) => o.id === u.organization_id)?.name ?? (u.organization_id || "—")}</td>
                <td>{ROL_NOMBRE[u.role]}</td>
                <td>{u.trust_score}/100</td>
                <td><Boton variante="secundario" aria-pressed={seleccion === u.id} onClick={() => setSeleccion(u.id)}>Gestionar</Boton></td>
              </tr>
            ))}
          </Tabla>
        ) : <p>No hay usuarios registrados.</p>}</Lectura>
      </Tarjeta>
      {persona && <GestionUsuario key={`${persona.id}:${persona.role}:${persona.organization_id ?? ""}`} persona={persona} organizaciones={organizaciones.datos ?? []} />}
    </div>
  );
}

function GestionUsuario({ persona, organizaciones }: { persona: Usuario; organizaciones: (Organizacion & { is_platform: boolean })[] }) {
  const { usuario, refrescar } = useSesion();
  const [rol, setRol] = useState(persona.role);
  const [orgId, setOrgId] = useState(persona.organization_id ?? "");
  const historial = useConsulta<EventoConfianza[]>(`/users/${persona.id}/trust-events`);
  const cambioRol = rol !== persona.role;
  const cambioOrg = !!orgId && orgId !== (persona.organization_id ?? "");
  const guardar = useAccion(async () => {
    const cuerpo: { role?: Rol; organizationId?: string } = {};
    if (cambioRol) cuerpo.role = rol;
    if (cambioOrg) cuerpo.organizationId = orgId;
    await api.patch(`/users/${persona.id}`, cuerpo);
    mutar("/users");
    mutar("/admin/actions");
    if (persona.id === usuario?.id) await refrescar();
  }, { ok: "Usuario actualizado" });
  const recalcular = useAccion(async () => {
    await api.post(`/users/${persona.id}/trust/recompute`);
    mutar("/users");
    mutar(`/users/${persona.id}/trust-events`);
    mutar("/admin/actions");
  }, { ok: "Puntaje de confianza recalculado" });

  return (
    <Tarjeta titulo={persona.full_name}>
      <div className={s.pila}>
        <form className={s.formulario} onSubmit={(e) => { e.preventDefault(); void guardar.ejecutar(); }}>
          <Campo etiqueta="Rol">
            <Selector value={rol} onChange={(e) => setRol(e.target.value as Rol)}>
              {(Object.keys(ROL_NOMBRE) as Rol[]).map((r) => (
                <option value={r} key={r}>{ROL_NOMBRE[r]}</option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Organización">
            <Selector value={orgId} onChange={(e) => setOrgId(e.target.value)}>
              <option value="" disabled={!!persona.organization_id}>Sin asignar</option>
              {organizaciones.map((o) => (
                <option value={o.id} key={o.id}>{o.name}{o.is_platform ? " · Plataforma" : ""}</option>
              ))}
            </Selector>
          </Campo>
          <div><Boton type="submit" disabled={!cambioRol && !cambioOrg} cargando={guardar.enviando}>Guardar cambios</Boton></div>
        </form>
        <div className={s.acciones}>
          <strong>Confianza {persona.trust_score}/100</strong>
          <Boton variante="secundario" cargando={recalcular.enviando} onClick={() => recalcular.ejecutar()}>Recalcular confianza</Boton>
        </div>
        <Lectura consulta={historial}>{(eventos) => eventos.length ? (
          <Tabla columnas={["Fecha", "Motivo", "Cambio", "Puntaje"]}>
            {eventos.map((e) => <tr key={e.id}><td>{fecha(e.created_at)}</td><td>{MOTIVOS[e.reason] ?? e.reason}</td>
              <td>{e.delta > 0 ? "+" : ""}{e.delta}</td><td>{e.score_after}</td></tr>)}
          </Tabla>
        ) : <p>Este usuario todavía no tiene eventos de confianza.</p>}</Lectura>
      </div>
    </Tarjeta>
  );
}
