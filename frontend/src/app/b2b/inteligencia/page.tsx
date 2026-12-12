"use client";
// Inteligencia de ubicación: dónde se recicla más (mapa de calor), qué zonas rinden y qué canecas
// conviene reubicar por baja concurrencia.
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { MoveRight } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { cop, num } from "@/lib/formato";
import type { CeldaCalor, NodoPocoUso, RendimientoZona } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Insignia, Segmentos, Tarjeta } from "@/components/ui";
import type { PuntoMapa } from "@/components/mapa/Mapa";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <div className={s.mapa} /> });
const TIPO_ZONA: Record<string, string> = { PLAYA: "Playa", CANO: "Caño", ESTABLECIMIENTO: "Establecimiento" };

/** De amarillo a rojo según la intensidad relativa. */
function colorCalor(t: number) {
  return t > 0.66 ? "#d1495b" : t > 0.33 ? "#ee964b" : "#f4d35e";
}

export default function Inteligencia() {
  const [dias, setDias] = useState<"7" | "30" | "90">("30");
  const calor = useConsulta<CeldaCalor[]>(`/geo/heatmap?cell=0.004&days=${dias}`, { cadaMs: 120000 });
  const zonas = useConsulta<RendimientoZona[]>(`/geo/zones/performance?days=${dias}`, { cadaMs: 120000 });
  const pocoUso = useConsulta<NodoPocoUso[]>(`/geo/nodes/low-activity?days=${dias}&maxDeposits=5`, { cadaMs: 120000 });

  const maxKg = Math.max(0.001, ...(calor.datos ?? []).map((x) => x.kg));
  const puntos: PuntoMapa[] = (calor.datos ?? []).map((x, i) => {
    const t = x.kg / maxKg;
    return { id: `c${i}`, lat: x.lat, lng: x.lng, clase: "marcadorCalor", html: `<i style="--d:${Math.round(40 + t * 90)}px;--c:${colorCalor(t)}"></i>` };
  });
  const maxZona = Math.max(0.001, ...(zonas.datos ?? []).map((z) => z.kg_per_node));

  return (
    <div className={c.pila}>
      <Encabezado
        titulo="Inteligencia de ubicación"
        sub="Dónde se recicla más, qué zonas rinden por caneca y cuáles conviene mover."
        accion={
          <Segmentos
            etiqueta="Periodo"
            valor={dias}
            onCambio={setDias}
            opciones={[
              { valor: "7", texto: "7 días" },
              { valor: "30", texto: "30 días" },
              { valor: "90", texto: "90 días" },
            ]}
          />
        }
      />
      <CajaError error={calor.error ?? zonas.error} reintentar={calor.recargar} />

      <div className={s.mapaSplit} style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)" }}>
        <Tarjeta
          titulo="Mapa de calor de depósitos"
          accion={
            <span className={s.leyendaCalor}>
              Menos <span /> Más kg
            </span>
          }
        >
          <div className={s.mapa}>
            <Mapa puntos={puntos} encuadrar />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Candidatas a reubicar">
          {pocoUso.cargando && <Esqueleto alto={120} />}
          {pocoUso.datos?.length === 0 && <p className={c.tenue}>Todas las canecas tienen buena concurrencia.</p>}
          <ul className={s.eventos}>
            {(pocoUso.datos ?? []).map((n) => (
              <li key={n.id}>
                <span>
                  <Link href={`/b2b/canecas/${n.id}`} className={c.loteId}>
                    {n.code}
                  </Link>{" "}
                  {n.name}
                  <br />
                  <small>
                    {num(n.deposits)} depósitos · {n.zone_name ?? "sin zona"}
                  </small>
                </span>
                <MoveRight size={16} />
              </li>
            ))}
          </ul>
          {!!pocoUso.datos?.length && <p className={c.tenue}>Menos de 5 depósitos en el periodo: considera moverlas a una zona con más tráfico.</p>}
        </Tarjeta>
      </div>

      <Tarjeta titulo="Rendimiento por zona" relleno={false} className={c.tarjetaTabla}>
        {zonas.cargando ? (
          <div className={c.relleno}>
            <Esqueleto alto={200} />
          </div>
        ) : (
          <div className={c.tablaCaja}>
            <table className={c.tabla}>
              <thead>
                <tr>
                  <th>Zona</th>
                  <th className={c.num}>Canecas</th>
                  <th className={c.num}>Depósitos</th>
                  <th className={c.num}>Kg</th>
                  <th>Kg por caneca</th>
                  <th className={c.num}>Pagado</th>
                </tr>
              </thead>
              <tbody>
                {(zonas.datos ?? []).map((z) => (
                  <tr key={z.id}>
                    <td>
                      <strong>{z.name}</strong>{" "}
                      <Insignia tono={Number(z.multiplier) > 1 ? "exito" : "neutro"}>
                        {TIPO_ZONA[z.kind] ?? z.kind} ×{num(Number(z.multiplier))}
                      </Insignia>
                    </td>
                    <td className={c.num}>{num(z.nodes)}</td>
                    <td className={c.num}>{num(z.deposits)}</td>
                    <td className={c.num}>{num(Math.round(z.kg * 10) / 10)}</td>
                    <td>
                      <span className={s.barraFila}>
                        <span className={s.barra}>
                          <i style={{ width: `${(z.kg_per_node / maxZona) * 100}%` }} />
                        </span>
                        {num(Math.round(z.kg_per_node * 10) / 10)}
                      </span>
                    </td>
                    <td className={c.num}>{cop(z.value_cop)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Tarjeta>
    </div>
  );
}
