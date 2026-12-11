"use client";
// Alertas (Punto 2 y empresa): disputas, rechazos, baterías bajas, retiros fallidos… y resolverlas.
import { useState } from "react";
import Link from "next/link";
import { BatteryLow, BellOff, CheckCheck, CircleDollarSign, IdCard, Scale, Wrench, type LucideIcon } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { fecha, haceCuanto } from "@/lib/formato";
import type { Alerta } from "@/lib/tipos";
import { Boton, CajaError, Encabezado, Esqueleto, Segmentos, Tarjeta, Vacio, useAccion } from "@/components/ui";
import s from "./consola.module.css";

const TIPO: Record<Alerta["kind"], { texto: string; icono: LucideIcon }> = {
  LOW_BATTERY: { texto: "Batería baja", icono: BatteryLow },
  LOT_DISPUTED: { texto: "Lote en disputa", icono: Scale },
  LOT_REJECTED: { texto: "Lote rechazado", icono: Scale },
  PAYOUT_FAILED: { texto: "Retiro fallido", icono: CircleDollarSign },
  KYC_PENDING: { texto: "KYC pendiente", icono: IdCard },
  NODE_MAINTENANCE: { texto: "Mantenimiento", icono: Wrench },
};

export default function Alertas({ base }: { base: string }) {
  const [abiertas, setAbiertas] = useState<"true" | "false">("true");
  const alertas = useConsulta<Alerta[]>(`/alerts?open=${abiertas}&limit=200`, { cadaMs: 15000 });
  return (
    <div className={s.pila}>
      <Encabezado titulo="Alertas" sub="Lo que necesita atención en la red: resuélvelas cuando estén atendidas." />
      <div className={s.filtros}>
        <Segmentos
          etiqueta="Estado"
          valor={abiertas}
          onCambio={setAbiertas}
          opciones={[
            { valor: "true", texto: "Abiertas" },
            { valor: "false", texto: "Resueltas" },
          ]}
        />
      </div>
      <CajaError error={alertas.error} reintentar={alertas.recargar} />
      {alertas.cargando && <Esqueleto alto={200} radio={16} />}
      {alertas.datos?.length === 0 && (
        <Tarjeta>
          <Vacio icono={<BellOff size={26} />} titulo={abiertas === "true" ? "Sin alertas abiertas" : "Aún no hay alertas resueltas"} />
        </Tarjeta>
      )}
      <div className={s.alertas}>
        {(alertas.datos ?? []).map((a) => (
          <FilaAlerta key={a.id} a={a} base={base} />
        ))}
      </div>
    </div>
  );
}

function FilaAlerta({ a, base }: { a: Alerta; base: string }) {
  const t = TIPO[a.kind] ?? { texto: a.kind, icono: Scale };
  const Icono = t.icono;
  const resolver = useAccion(
    async () => {
      await api.post(`/alerts/${a.id}/resolve`);
      mutar("/alerts");
    },
    { ok: "Alerta resuelta" },
  );
  return (
    <div className={s.alerta} data-sev={a.severity}>
      <span className={s.alertaIcono}>
        <Icono size={18} />
      </span>
      <div className={s.alertaTexto}>
        <small>
          {t.texto} · {a.severity === "CRITICAL" ? "Crítica" : a.severity === "WARN" ? "Atención" : "Info"} · {haceCuanto(a.created_at)}
        </small>
        <strong>{a.message}</strong>
        {a.lot_id && (
          <Link href={`${base}/lotes/${a.lot_id}`} className={s.verTodo}>
            Abrir lote
          </Link>
        )}
      </div>
      {a.resolved_at ? (
        <span className={s.tenue}>Resuelta {fecha(a.resolved_at)}</span>
      ) : (
        <Boton tamano="chico" variante="secundario" icono={<CheckCheck size={15} />} cargando={resolver.enviando} onClick={() => resolver.ejecutar()}>
          Resolver
        </Boton>
      )}
    </div>
  );
}
