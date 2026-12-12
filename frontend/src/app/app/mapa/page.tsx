"use client";
// Mapa de canecas cercanas y zonas que pagan más (multiplicador por zona: ciudad, playa, caño).
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Navigation, ScanLine } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { clavePos, useUbicacion } from "@/lib/ubicacion";
import { distancia, infoPolimero, num } from "@/lib/formato";
import type { NodoCercano, Zona } from "@/lib/tipos";
import { BotonLink, CajaError, Esqueleto, Insignia } from "@/components/ui";
import type { PuntoMapa, ZonaMapa } from "@/components/mapa/Mapa";
import s from "./mapa.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <Esqueleto alto="100%" radio={0} /> });

const COLOR_ZONA: Record<string, string> = { ESTABLECIMIENTO: "#2f8a1f", PLAYA: "#0d6b72", CANO: "#8a5a1f" };

export default function MapaCanecas() {
  const pos = useUbicacion();
  const nodos = useConsulta<NodoCercano[]>(`/geo/nodes/nearby?${clavePos(pos)}&radiusM=20000&limit=50`, { cadaMs: 30000 });
  const zonas = useConsulta<Zona[]>("/geo/zones");
  const [elegido, setElegido] = useState<string | null>(null);
  const lista = useMemo(() => nodos.datos ?? [], [nodos.datos]);
  const sel = lista.find((n) => n.id === elegido) ?? lista[0];

  const puntos = useMemo<PuntoMapa[]>(
    () =>
      lista.map((n) => ({
        id: n.id,
        lat: Number(n.lat),
        lng: Number(n.lng),
        activo: n.id === sel?.id,
        html: `<span>${n.open_blocks}</span>`,
      })),
    [lista, sel?.id],
  );
  const capas = useMemo<ZonaMapa[]>(
    () =>
      (zonas.datos ?? [])
        .filter((z) => z.area)
        .map((z) => ({ id: z.id, nombre: z.name, area: z.area as GeoJSON.Geometry, color: COLOR_ZONA[z.kind?.toUpperCase()] ?? "#2f8a1f" })),
    [zonas.datos],
  );

  return (
    <div className={s.pantalla}>
      <div className={s.mapa}>
        <Mapa puntos={puntos} zonas={capas} yo={pos.real ? pos : null} onPunto={setElegido} />
        <div className={s.leyenda}>
          {Object.entries({ Ciudad: COLOR_ZONA.ESTABLECIMIENTO, Playa: COLOR_ZONA.PLAYA, Caño: COLOR_ZONA.CANO }).map(([t, c]) => (
            <span key={t}>
              <i style={{ background: c }} />
              {t}
            </span>
          ))}
        </div>
      </div>

      <CajaError error={nodos.error} reintentar={nodos.recargar} />

      {sel ? (
        <section className={s.ficha}>
          <header>
            <div>
              <span className={s.codigo}>{sel.code}</span>
              <h2>{sel.name}</h2>
              <p>
                {distancia(sel.distance_m)} · {sel.zone_name ?? "Cartagena"}
              </p>
            </div>
            {Number(sel.multiplier) > 1 && <Insignia tono="marca">Paga ×{num(sel.multiplier)}</Insignia>}
          </header>
          <div className={s.bloques}>
            {sel.blocks.map((b) => {
              const lleno = b.locked || b.fillRatio >= 0.8;
              return (
                <div key={b.level} data-lleno={lleno || undefined}>
                  <span className={s.bloqueTubo}>
                    <i style={{ height: `${Math.min(100, b.fillRatio * 100)}%`, background: infoPolimero(b.polymer).color }} />
                  </span>
                  <strong>{infoPolimero(b.polymer).nombre}</strong>
                  <small>{lleno ? "Lleno" : `${Math.round(b.fillRatio * 100)} %`}</small>
                </div>
              );
            })}
          </div>
          <div className={s.acciones}>
            <BotonLink href="/app/escanear" variante="acento" icono={<ScanLine size={18} />} ancho>
              Escanear aquí
            </BotonLink>
            <Link className={s.ir} href={`https://www.google.com/maps/dir/?api=1&destination=${sel.lat},${sel.lng}`} target="_blank" rel="noreferrer" aria-label="Cómo llegar">
              <Navigation size={18} />
            </Link>
          </div>
        </section>
      ) : (
        !nodos.cargando && <p className={s.nada}>No hay canecas activas a menos de 20 km.</p>
      )}

      {lista.length > 1 && (
        <div className={s.carrusel}>
          {lista.map((n) => (
            <button key={n.id} type="button" onClick={() => setElegido(n.id)} aria-pressed={n.id === sel?.id}>
              <strong>{n.code}</strong>
              <span>{distancia(n.distance_m)}</span>
              <small>
                {n.open_blocks}/{n.total_blocks} abiertos
              </small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
