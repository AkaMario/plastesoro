"use client";
// Mapa real de Cartagena para los trayectos (MapLibre + teselas de OpenStreetMap, el mismo de la
// plataforma). Los puntos salen de la API: garitas (/geo/nodes/nearby), puntos de canje
// (/redemption-points) y comercios aliados (/merchants). El trayecto une los puntos reales más
// cercanos entre sí; si la base aún no tiene datos, usa ubicaciones de respaldo en la ciudad.
import { useEffect, useMemo, useRef } from "react";
import maplibregl, { type Map as MLMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useConsulta } from "@/lib/consulta";
import { CARTAGENA, clavePos } from "@/lib/ubicacion";
import { metrosEntre } from "@/lib/formato";
import type { Comercio, NodoCercano, PuntoCanje } from "@/lib/tipos";
import type { Ruta } from "./historias";
import s from "./recorrido.module.css";

type Tipo = "garita" | "canje" | "aliado" | "punto2" | "driver";
type Sitio = { lat: number; lng: number; nombre: string; tipo: Tipo };

const COLOR: Record<Tipo, string> = { garita: "#3fbf5a", canje: "#0f5132", aliado: "#e0a030", punto2: "#14a0aa", driver: "#ff7a45" };

// respaldo (solo si la API no devuelve puntos) y sitios que no viven en la base
const RESPALDO: Record<Tipo, Sitio> = {
  garita: { lat: 10.3995, lng: -75.5535, nombre: "Garita · Bocagrande", tipo: "garita" },
  canje: { lat: 10.4236, lng: -75.5503, nombre: "Punto de canje · Centro", tipo: "canje" },
  aliado: { lat: 10.4251, lng: -75.5478, nombre: "Comercio aliado", tipo: "aliado" },
  punto2: { lat: 10.3285, lng: -75.495, nombre: "Punto 2 · Mamonal", tipo: "punto2" },
  driver: { lat: 10.4105, lng: -75.5225, nombre: "Driver · base", tipo: "driver" },
};

const RUTAS: Record<Ruta, { desde: Tipo; hasta: Tipo; quien: string; texto: string }> = {
  aCanje: { desde: "garita", hasta: "canje", quien: "Persona", texto: "Camina al punto de canje más cercano" },
  aAliado: { desde: "canje", hasta: "aliado", quien: "Persona", texto: "Usa su bono en un comercio aliado" },
  driverACaneca: { desde: "driver", hasta: "garita", quien: "Driver", texto: "Ruta agrupada de recolección" },
  aPunto2: { desde: "garita", hasta: "punto2", quien: "Driver", texto: "Lote en tránsito · precinto PRC-0412" },
};

const ESTILO: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap", maxzoom: 19 },
  },
  layers: [{ id: "osm", type: "raster", source: "osm", paint: { "raster-saturation": -0.35 } }],
};

/** El más cercano a `a` que esté al menos a `minimo` metros (para que el trayecto se vea); si no hay, el más cercano. */
function cercano<T extends { lat: number; lng: number }>(lista: T[], a: { lat: number; lng: number }, minimo = 0) {
  const lejos = lista.filter((p) => metrosEntre(a, p) >= minimo);
  const base = lejos.length ? lejos : lista;
  return base.reduce<T | null>((m, p) => (!m || metrosEntre(a, p) < metrosEntre(a, m) ? p : m), null);
}
/** Arco suave entre dos puntos (para que el trayecto no sea una recta). */
function arco(a: Sitio, b: Sitio, n = 64): [number, number][] {
  const mx = (a.lng + b.lng) / 2 - (b.lat - a.lat) * 0.06;
  const my = (a.lat + b.lat) / 2 + (b.lng - a.lng) * 0.06;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [u * u * a.lng + 2 * u * t * mx + t * t * b.lng, u * u * a.lat + 2 * u * t * my + t * t * b.lat];
  });
}
function distanciaTexto(m: number) {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`;
}
function marcador(tipo: Tipo, grande: boolean) {
  const el = document.createElement("div");
  el.className = s.mapaPin;
  el.style.setProperty("--c", COLOR[tipo]);
  if (grande) el.dataset.grande = "";
  return el;
}
const mismo = (a: Sitio, b: Sitio) => a.lat === b.lat && a.lng === b.lng;

export default function Mapa({ ruta, dur }: { ruta: Ruta; dur: number; id: string }) {
  const nodos = useConsulta<NodoCercano[]>(`/geo/nodes/nearby?${clavePos(CARTAGENA)}&radiusM=25000&limit=50`);
  const canjes = useConsulta<PuntoCanje[]>("/redemption-points");
  const aliados = useConsulta<Comercio[]>("/merchants");
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<MLMap | null>(null);
  const r = RUTAS[ruta];

  const datos = useMemo(() => {
    const ns = (nodos.datos ?? []).filter((n) => n.lat != null && n.lng != null);
    const cs = canjes.datos ?? [];
    const as = aliados.datos ?? [];
    const g = ns[0];
    const garita: Sitio = g ? { lat: g.lat, lng: g.lng, nombre: g.name, tipo: "garita" } : RESPALDO.garita;
    const c = cercano(cs, garita, 900);
    const canje: Sitio = c ? { lat: c.lat, lng: c.lng, nombre: c.name, tipo: "canje" } : RESPALDO.canje;
    const al = cercano(as, canje, 400);
    const aliado: Sitio = al ? { lat: al.lat, lng: al.lng, nombre: al.name, tipo: "aliado" } : RESPALDO.aliado;
    const sitios: Record<Tipo, Sitio> = { garita, canje, aliado, punto2: RESPALDO.punto2, driver: RESPALDO.driver };
    const todos: Sitio[] = [
      ...ns.map((n) => ({ lat: n.lat, lng: n.lng, nombre: n.name, tipo: "garita" as const })),
      ...cs.map((p) => ({ lat: p.lat, lng: p.lng, nombre: p.name, tipo: "canje" as const })),
      ...as.map((p) => ({ lat: p.lat, lng: p.lng, nombre: p.name, tipo: "aliado" as const })),
    ];
    return { sitios, todos, reales: todos.length > 0 };
  }, [nodos.datos, canjes.datos, aliados.datos]);

  const desde = datos.sitios[r.desde];
  const hasta = datos.sitios[r.hasta];
  const metros = metrosEntre(desde, hasta);

  // el mapa se crea una vez
  useEffect(() => {
    const m = new maplibregl.Map({
      container: caja.current!,
      style: ESTILO,
      center: [CARTAGENA.lng, CARTAGENA.lat],
      zoom: 13,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
    mapa.current = m;
    return () => m.remove();
  }, []);

  // puntos, trayecto animado y encuadre
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    const marcas: Marker[] = [];
    let cuadro = 0;
    const linea = arco(desde, hasta);
    const pintar = () => {
      for (const p of datos.todos) {
        if (mismo(p, desde) || mismo(p, hasta)) continue;
        marcas.push(
          new maplibregl.Marker({ element: marcador(p.tipo, false) })
            .setLngLat([p.lng, p.lat])
            .setPopup(new maplibregl.Popup({ offset: 10 }).setText(p.nombre))
            .addTo(m),
        );
      }
      for (const p of [desde, hasta]) {
        const el = marcador(p.tipo, true);
        const rot = document.createElement("span");
        rot.textContent = p.nombre;
        el.appendChild(rot);
        marcas.push(new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(m));
      }
      const punto = document.createElement("div");
      punto.className = s.mapaMovil;
      const movil = new maplibregl.Marker({ element: punto }).setLngLat(linea[0]).addTo(m);
      marcas.push(movil);

      const trazo = (coords: [number, number][]): GeoJSON.Feature => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } });
      const fuente = m.getSource("trayecto") as maplibregl.GeoJSONSource | undefined;
      if (fuente) fuente.setData(trazo([linea[0]]));
      else {
        m.addSource("trayecto", { type: "geojson", data: trazo([linea[0]]) });
        m.addLayer({ id: "trayecto-borde", type: "line", source: "trayecto", paint: { "line-color": "#ffffff", "line-width": 9, "line-opacity": 0.9 }, layout: { "line-cap": "round" } });
        m.addLayer({ id: "trayecto", type: "line", source: "trayecto", paint: { "line-color": "#1f8a3c", "line-width": 5 }, layout: { "line-cap": "round" } });
      }
      const limites = new maplibregl.LngLatBounds();
      linea.forEach((c) => limites.extend(c));
      // deja libre la esquina de la ficha (abajo a la izquierda) y la tarjeta de arriba a la derecha
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      const ancho = w > 900;
      m.fitBounds(limites, {
        padding: ancho
          ? { top: Math.min(170, h * 0.2), bottom: Math.min(120, h * 0.15), left: Math.min(560, w * 0.42), right: 120 }
          : { top: 150, bottom: Math.min(360, h * 0.45), left: 50, right: 50 },
        maxZoom: 15.5,
        duration: 900,
      });

      const t0 = performance.now() + 900;
      const largo = Math.max(2, dur - 1) * 1000;
      const avanzar = () => {
        const k = Math.min(1, Math.max(0, (performance.now() - t0) / largo));
        const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
        const n = Math.max(1, Math.round(e * (linea.length - 1)));
        (m.getSource("trayecto") as maplibregl.GeoJSONSource | undefined)?.setData(trazo(linea.slice(0, n + 1)));
        movil.setLngLat(linea[n]);
        if (k < 1) cuadro = requestAnimationFrame(avanzar);
      };
      cuadro = requestAnimationFrame(avanzar);
    };
    if (m.isStyleLoaded()) pintar();
    else m.once("load", pintar);
    return () => {
      m.off("load", pintar);
      cancelAnimationFrame(cuadro);
      marcas.forEach((x) => x.remove());
    };
  }, [datos, desde, hasta, dur]);

  return (
    <div className={s.mapa}>
      <div ref={caja} className={s.mapaLienzo} />
      <div className={s.mapaFicha}>
        <span>{r.quien}</span>
        <strong>{r.texto}</strong>
        <small>
          {desde.nombre} → {hasta.nombre} · {distanciaTexto(metros)}
        </small>
      </div>
      <ul className={s.mapaLeyenda}>
        <li style={{ ["--c" as string]: COLOR.garita }}>Garitas</li>
        <li style={{ ["--c" as string]: COLOR.canje }}>Puntos de canje</li>
        <li style={{ ["--c" as string]: COLOR.aliado }}>Comercios aliados</li>
        <li style={{ ["--c" as string]: COLOR.punto2 }}>Punto 2</li>
        <li className={s.mapaFuente}>{datos.reales ? "Puntos reales de la plataforma" : "Sin puntos en la base: ubicaciones de ejemplo"}</li>
      </ul>
    </div>
  );
}
