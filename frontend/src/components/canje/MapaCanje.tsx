"use client";
// Mapa de la ciudad con los puntos de canje (dorado) y los comercios aliados (blanco).
import { useState } from "react";
import dynamic from "next/dynamic";
import { Clock, MapPin, Store, Wallet } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import type { Comercio, PuntoCanje } from "@/lib/tipos";
import type { PuntoMapa } from "@/components/mapa/Mapa";
import { CajaError, Esqueleto, Segmentos } from "@/components/ui";
import s from "./canje.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <div className={s.mapa} /> });

const TIPO: Record<Comercio["kind"], string> = { RESTAURANTE: "Restaurante", CAFE: "Café", TIENDA: "Tienda", OTRO: "Comercio" };

export default function MapaCanje({ inicial = "puntos" }: { inicial?: "puntos" | "aliados" | "todos" }) {
  const puntos = useConsulta<PuntoCanje[]>("/redemption-points");
  const aliados = useConsulta<Comercio[]>("/merchants");
  const [ver, setVer] = useState(inicial);
  const [activo, setActivo] = useState<string | null>(null);

  const p = ver !== "aliados" ? (puntos.datos ?? []) : [];
  const a = ver !== "puntos" ? (aliados.datos ?? []) : [];
  const marcas: PuntoMapa[] = [
    ...p.map((x, i) => ({ id: x.id, lat: Number(x.lat), lng: Number(x.lng), html: `<span>${i + 1}</span>`, activo: x.id === activo, clase: "marcadorPlastesoro marcadorCanje" })),
    ...a.map((x) => ({ id: x.id, lat: Number(x.lat), lng: Number(x.lng), html: "<span>B</span>", activo: x.id === activo, clase: "marcadorPlastesoro marcadorAliado" })),
  ];

  return (
    <div className={s.mapaCaja}>
      <Segmentos
        etiqueta="Qué mostrar"
        valor={ver}
        onCambio={setVer}
        opciones={[
          { valor: "puntos", texto: "Puntos de canje" },
          { valor: "aliados", texto: "Comercios aliados" },
          { valor: "todos", texto: "Todos" },
        ]}
      />
      <CajaError error={puntos.error ?? aliados.error} />
      <div className={s.mapaSplit}>
        <div className={s.mapa}>
          <Mapa key={ver} puntos={marcas} onPunto={setActivo} encuadrar />
        </div>
        <ul className={s.lugares}>
          {(puntos.cargando || aliados.cargando) && <Esqueleto alto={160} radio={12} />}
          {p.map((x, i) => (
            <li key={x.id} data-activo={x.id === activo || undefined} onClick={() => setActivo(x.id)}>
              <span className={s.pin} data-tipo="canje">
                {i + 1}
              </span>
              <span>
                <b>{x.name}</b>
                <small>
                  <MapPin size={12} /> {x.address}
                </small>
                <small>
                  <Clock size={12} /> {x.hours}
                </small>
              </span>
              <Wallet size={16} />
            </li>
          ))}
          {a.map((x) => (
            <li key={x.id} data-activo={x.id === activo || undefined} onClick={() => setActivo(x.id)}>
              <span className={s.pin} data-tipo="aliado">
                B
              </span>
              <span>
                <b>{x.name}</b>
                <small>
                  {TIPO[x.kind]} · {x.address}
                </small>
                {x.offer && <small className={s.oferta}>{x.offer}</small>}
              </span>
              <Store size={16} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
