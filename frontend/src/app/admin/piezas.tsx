"use client";

import type { ReactNode } from "react";
import { CajaError, Esqueleto } from "@/components/ui";
import type { useConsulta } from "@/lib/consulta";
import s from "./admin.module.css";

export type Salud = {
  status: string;
  db: { latencyMs: number; postgis: string; migration: string };
  queue: string;
  mqtt: string;
  auth: string;
  payouts: { provider: string; live: boolean };
};

export function Lectura<T>({ consulta, children }: { consulta: ReturnType<typeof useConsulta<T>>; children: (datos: T) => ReactNode }) {
  if (consulta.error) return <CajaError error={consulta.error} reintentar={consulta.recargar} />;
  if (consulta.cargando) return <Esqueleto alto={160} radio={16} />;
  return consulta.datos !== undefined ? children(consulta.datos) : null;
}

export function Tabla({ columnas, children }: { columnas: string[]; children: ReactNode }) {
  return (
    <div className={s.tablaCaja}>
      <table className={s.tabla}>
        <thead><tr>{columnas.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
