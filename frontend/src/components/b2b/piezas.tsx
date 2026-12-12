"use client";
// Piezas de la consola de empresa: organización actual, canecas con sus bloques y visuales de llenado.
import { useState } from "react";
import { api } from "@/lib/api";
import { useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { ORG_DEMO } from "@/lib/demo";
import { haceCuanto, infoPolimero, type Tono } from "@/lib/formato";
import type { Nodo } from "@/lib/tipos";
import { Insignia } from "@/components/ui";
import type { PuntoMapa } from "@/components/mapa/Mapa";
import s from "./b2b.module.css";

/** Organización de la sesión. PLATFORM_ADMIN no tiene una: ve la de la demo. */
export function useOrgId() {
  const u = useUsuario();
  return u.organization_id ?? ORG_DEMO;
}

/** Canecas de la organización con sus bloques (la lista de la API no los trae: se piden en paralelo). */
export function useCanecas(cadaMs = 20000) {
  const org = useOrgId();
  return useConsulta<Nodo[]>(`/nodes?organizationId=${org}#con-bloques`, {
    cadaMs,
    buscar: async () => {
      const lista = await api.get<Nodo[]>(`/nodes?organizationId=${org}`);
      return Promise.all(lista.map((n) => api.get<Nodo>(`/nodes/${n.id}`).catch(() => n)));
    },
  });
}

export const ESTADO_NODO: Record<Nodo["status"], { texto: string; tono: Tono }> = {
  ACTIVE: { texto: "Activa", tono: "exito" },
  MAINTENANCE: { texto: "Mantenimiento", tono: "aviso" },
  PENDING_ACTIVATION: { texto: "Por activar", tono: "info" },
  INACTIVE: { texto: "Inactiva", tono: "neutro" },
};

export function InsigniaNodo({ estado }: { estado: Nodo["status"] }) {
  const e = ESTADO_NODO[estado];
  return (
    <Insignia tono={e?.tono} punto>
      {e?.texto ?? estado}
    </Insignia>
  );
}

/** Llenado máximo entre los bloques: lo que decide si hay que ir a recoger. */
export const llenadoMax = (n: Nodo) => Math.max(0, ...(n.blocks ?? []).map((b) => Number(b.fill_ratio)));

/** Barras de llenado de los 4 bloques, con la línea del 80 % donde se sella. */
export function Bloques({ n, grande }: { n: Nodo; grande?: boolean }) {
  return (
    <div className={s.bloques} data-grande={grande || undefined}>
      {(n.blocks ?? []).map((b) => {
        const f = Math.min(1, Number(b.fill_ratio));
        return (
          <div key={b.id} className={s.bloque} title={`${infoPolimero(b.polymer).nombre}: ${Math.round(f * 100)} %${b.locked ? " · sellado" : ""}`}>
            <span className={s.tubo} data-lleno={b.locked || undefined}>
              <i style={{ height: `${f * 100}%`, background: infoPolimero(b.polymer).color }} />
              <b />
            </span>
            {grande && (
              <>
                <strong>{infoPolimero(b.polymer).nombre}</strong>
                <small>{b.locked ? "Sellado" : `${Math.round(f * 100)} %`}</small>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Marcador del mapa: color según el bloque más lleno. */
export function puntoCaneca(n: Nodo, activo?: boolean): PuntoMapa | null {
  if (n.lat == null || n.lng == null) return null;
  const f = llenadoMax(n);
  return { id: n.id, lat: Number(n.lat), lng: Number(n.lng), html: `<span>${Math.round(f * 100)}</span>`, activo };
}

export function UltimaSenal({ n }: { n: Nodo }) {
  const [ahora] = useState(() => Date.now());
  if (!n.last_seen_at) return <span className={s.tenue}>Sin señal</span>;
  const min = (ahora - new Date(n.last_seen_at).getTime()) / 60000;
  return (
    <span className={s.senal} data-vieja={min > 30 || undefined}>
      <i /> {haceCuanto(n.last_seen_at)}
    </span>
  );
}
