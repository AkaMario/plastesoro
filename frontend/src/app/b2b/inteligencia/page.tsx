"use client";
// Inteligencia de ubicación: dónde se recicla más (mapa de calor), qué zonas rinden y qué canecas
// conviene reubicar por baja concurrencia. Además, «zonas prioritarias»: dónde es más probable que se
// acumule plástico (lugares reales de OpenStreetMap + llenado de las canecas), para decidir dónde poner
// la próxima caneca.
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Flame, MoveRight, Sparkles } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { cop, num } from "@/lib/formato";
import type { CeldaCalor, NodoCercano, NodoPocoUso, RendimientoZona } from "@/lib/tipos";
import { CARTAGENA, clavePos } from "@/lib/ubicacion";
import { calcularPrioridad, interpretarConsulta, zonasRojas, type DatosLugares } from "@/lib/prioridad";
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
  // zonas prioritarias de residuos
  const [capa, setCapa] = useState<"depositos" | "prioridad">("prioridad");
  const [lugares, setLugares] = useState<DatosLugares | null>(null);
  useEffect(() => {
    fetch("/datos/cartagena-lugares.json")
      .then((r) => r.json())
      .then(setLugares)
      .catch(() => setLugares(null));
  }, []);
  const nodos = useConsulta<NodoCercano[]>(`/geo/nodes/nearby?${clavePos(CARTAGENA)}&radiusM=25000&limit=100`, { cadaMs: 120000 });
  const EJEMPLOS = [
    "Identifica los centros comerciales, zonas verdes y cuerpos de agua con avenidas cerca",
    "Caños y ciénagas cerca de avenidas",
    "Playas y mercados",
    "Terminales de transporte con mucho tráfico",
  ];
  const [texto, setTexto] = useState(EJEMPLOS[0]);
  const [consulta, setConsulta] = useState(EJEMPLOS[0]);
  const filtro = useMemo(() => interpretarConsulta(consulta), [consulta]);
  const celdas = useMemo(() => {
    if (!lugares) return [];
    const canecas = (nodos.datos ?? []).map((n) => ({
      lat: n.lat,
      lng: n.lng,
      llenado: n.blocks.length ? n.blocks.reduce((a, b) => a + b.fillRatio, 0) / n.blocks.length : 0,
    }));
    return calcularPrioridad(lugares, canecas, filtro);
  }, [lugares, nodos.datos, filtro]);
  const rojas = useMemo(() => zonasRojas(celdas), [celdas]);
  const puntosRojos: PuntoMapa[] = rojas.map((z, i) => ({ id: `r${i}`, lat: z.lat, lng: z.lng, clase: "marcadorRojo", html: `<b>${i + 1}</b>` }));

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

      {capa === "prioridad" && (
        <Tarjeta titulo="Pregúntale al mapa">
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              setConsulta(texto);
            }}
            style={{ display: "flex", gap: 10, flexWrap: "wrap" }}
          >
            <input
              value={texto}
              onChange={(ev) => setTexto(ev.target.value)}
              aria-label="Consulta"
              placeholder="Ej.: centros comerciales y zonas verdes con avenidas cerca"
              style={{ flex: "1 1 420px", padding: "11px 14px", borderRadius: 12, border: "1px solid var(--borde)", font: "inherit", background: "var(--superficie)" }}
            />
            <button type="submit" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "11px 18px", borderRadius: 12, border: 0, background: "var(--marca)", color: "#fff", font: "inherit", fontWeight: 700, cursor: "pointer" }}>
              <Sparkles size={16} /> Buscar zonas
            </button>
          </form>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
            {EJEMPLOS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  setTexto(e);
                  setConsulta(e);
                }}
                style={{ padding: "6px 12px", borderRadius: 999, border: "1px solid var(--borde)", background: e === consulta ? "var(--superficie-2, #e8f3e6)" : "transparent", font: "inherit", fontSize: 13, cursor: "pointer" }}
              >
                {e}
              </button>
            ))}
          </div>
          <p className={c.tenue} style={{ marginTop: 10 }}>
            Entendí: <strong>{filtro.entendido.join(" · ")}</strong> · {celdas.length} zonas con riesgo
          </p>
        </Tarjeta>
      )}

      <div className={s.mapaSplit} style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)" }}>
        <Tarjeta
          titulo={capa === "prioridad" ? "Zonas prioritarias de residuos" : "Mapa de calor de depósitos"}
          accion={
            <Segmentos
              etiqueta="Capa"
              valor={capa}
              onCambio={setCapa}
              opciones={[
                { valor: "prioridad", texto: "Zonas prioritarias" },
                { valor: "depositos", texto: "Depósitos" },
              ]}
            />
          }
        >
          <div className={s.mapa}>
            {capa === "prioridad" ? <Mapa key="prioridad" puntos={puntosRojos} calor={celdas} encuadrar /> : <Mapa key="depositos" puntos={puntos} encuadrar />}
          </div>
          <p className={c.tenue} style={{ marginTop: 10 }}>
            {capa === "prioridad"
              ? `Rojo: más probabilidad de acumular plástico. Cruza comercios, mercados, terminales, zonas verdes, playas y orillas de agua con avenidas principales y el llenado de las canecas. Lugares: ${lugares?.fuente ?? "OpenStreetMap"}.`
              : "Menos kg en amarillo, más kg en rojo."}
          </p>
        </Tarjeta>
        {capa === "prioridad" ? (
          <Tarjeta titulo="Dónde poner la próxima caneca">
            {!lugares && <Esqueleto alto={160} />}
            <ul className={s.eventos}>
              {rojas.map((z, i) => (
                <li key={i}>
                  <span>
                    <Flame size={14} color="#d1495b" /> <strong>Zona {i + 1}</strong>
                    {z.cerca ? ` · cerca de ${z.cerca}` : ""}
                    <br />
                    <small>
                      {z.motivos.join(" · ")} · prioridad {Math.round(z.peso * 100)}
                    </small>
                  </span>
                  <Link href={`/b2b/canecas/nueva?lat=${z.lat.toFixed(5)}&lng=${z.lng.toFixed(5)}`} title="Instalar una caneca aquí">
                    <MoveRight size={16} />
                  </Link>
                </li>
              ))}
            </ul>
            <p className={c.tenue}>Versión 1: aún no incluye reportes de basura de la ciudadanía ni del operador de aseo.</p>
          </Tarjeta>
        ) : (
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
        )}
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
