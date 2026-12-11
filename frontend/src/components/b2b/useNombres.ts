"use client";
// Nombres del personal de la organización (conductores y operadores) para mostrar en tablas.
import { useConsulta } from "@/lib/consulta";
import type { Usuario } from "@/lib/tipos";

export function usePersonal() {
  return useConsulta<Usuario[]>("/users", { cadaMs: 60000 });
}

export function useNombres() {
  const p = usePersonal();
  const mapa = new Map((p.datos ?? []).map((u) => [u.id, u.full_name]));
  return (id: string | null | undefined) => (id ? (mapa.get(id) ?? `···${id.slice(-6)}`) : null);
}
