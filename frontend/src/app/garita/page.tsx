"use client";
// Elegir qué garita mostrar en el kiosco (para la demo, cada pantalla abre una).
import Link from "next/link";
import { ArrowRight, MonitorSmartphone } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import type { NodoCercano } from "@/lib/tipos";
import Logo from "@/components/marca/Logo";
import { CajaError, Esqueleto, Insignia } from "@/components/ui";
import s from "./garitas.module.css";

// Centro de Cartagena y radio amplio: la lista sale del endpoint público de garitas cercanas, que
// funciona sin sesión (la pantalla de la garita no inicia sesión) y trae solo las activas.
const CARTAGENA = "lat=10.4&lng=-75.5&radiusM=50000&limit=100";

export default function Garitas() {
  const nodos = useConsulta<NodoCercano[]>(`/geo/nodes/nearby?${CARTAGENA}`, { cadaMs: 15000 });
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
        {[...(nodos.datos ?? [])].sort((a, b) => a.code.localeCompare(b.code)).map((n) => (
          <Link key={n.id} href={`/garita/${n.id}`} className={s.item}>
            <span className={s.codigo}>{n.code}</span>
            <strong>{n.name}</strong>
            <Insignia tono="exito" punto>
              Activa
            </Insignia>
            <ArrowRight size={18} />
          </Link>
        ))}
      </div>
    </main>
  );
}
