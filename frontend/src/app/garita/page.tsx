"use client";
// Elegir qué garita mostrar en el kiosco (para la demo, cada pantalla abre una).
import Link from "next/link";
import { ArrowRight, MonitorSmartphone } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import type { Nodo } from "@/lib/tipos";
import Logo from "@/components/marca/Logo";
import { CajaError, Esqueleto, Insignia } from "@/components/ui";
import s from "./garitas.module.css";

const ESTADO: Record<Nodo["status"], { texto: string; tono: "exito" | "aviso" | "neutro" | "info" }> = {
  ACTIVE: { texto: "Activa", tono: "exito" },
  MAINTENANCE: { texto: "Mantenimiento", tono: "aviso" },
  PENDING_ACTIVATION: { texto: "Por activar", tono: "info" },
  INACTIVE: { texto: "Inactiva", tono: "neutro" },
};

export default function Garitas() {
  const nodos = useConsulta<Nodo[]>("/nodes", { cadaMs: 15000 });
  return (
    <main className={s.pantalla}>
      <header>
        <Logo tamano={30} />
        <h1>
          <MonitorSmartphone size={26} /> Pantalla de garita
        </h1>
        <p>Elige la caneca que va a mostrar esta pantalla. Incluye un simulador de hardware para la demo.</p>
      </header>
      <CajaError error={nodos.error} reintentar={nodos.recargar} />
      <div className={s.lista}>
        {nodos.cargando && [1, 2, 3].map((i) => <Esqueleto key={i} alto={86} radio={18} />)}
        {nodos.datos?.map((n) => (
          <Link key={n.id} href={`/garita/${n.id}`} className={s.item}>
            <span className={s.codigo}>{n.code}</span>
            <strong>{n.name}</strong>
            <Insignia tono={ESTADO[n.status]?.tono} punto>
              {ESTADO[n.status]?.texto ?? n.status}
            </Insignia>
            <ArrowRight size={18} />
          </Link>
        ))}
      </div>
    </main>
  );
}
