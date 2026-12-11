"use client";
// Mapa base (MapLibre + teselas de OpenStreetMap) con zonas como polígonos y puntos como marcadores.
// Lo usan el reciclador (canecas cercanas) y, después, la empresa y el driver.
import { useEffect, useRef } from "react";
import maplibregl, { type Map as MLMap, type Marker } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { CARTAGENA } from "@/lib/ubicacion";

export type PuntoMapa = { id: string; lat: number; lng: number; html: string; activo?: boolean; clase?: string };
export type ZonaMapa = { id: string; nombre: string; area: GeoJSON.Geometry; color: string };

const ESTILO: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: "raster",
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap",
      maxzoom: 19,
    },
  },
  layers: [
    {
      id: "osm",
      type: "raster",
      source: "osm",
      paint: { "raster-saturation": -0.55, "raster-brightness-min": 0.06, "raster-contrast": -0.05 },
    },
  ],
};

export default function Mapa({
  puntos,
  zonas = [],
  yo,
  onPunto,
  alClic,
  encuadrar,
  className,
}: {
  puntos: PuntoMapa[];
  zonas?: ZonaMapa[];
  yo?: { lat: number; lng: number } | null;
  onPunto?: (id: string) => void;
  /** Clic en el mapa (no en un marcador): por ejemplo, para ubicar una caneca nueva. */
  alClic?: (p: { lat: number; lng: number }) => void;
  /** Al llegar los puntos por primera vez, ajusta el mapa para que se vean todos. */
  encuadrar?: boolean;
  className?: string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const mapa = useRef<MLMap | null>(null);
  const marcadores = useRef<Marker[]>([]);
  const yoMarcador = useRef<Marker | null>(null);
  const alPunto = useRef(onPunto);
  const alClicRef = useRef(alClic);
  const encuadrado = useRef(false);
  useEffect(() => {
    alPunto.current = onPunto;
    alClicRef.current = alClic;
  }, [onPunto, alClic]);

  useEffect(() => {
    const m = new maplibregl.Map({
      container: caja.current!,
      style: ESTILO,
      center: [yo?.lng ?? CARTAGENA.lng, yo?.lat ?? CARTAGENA.lat],
      zoom: 13,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("click", (e) => alClicRef.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
    mapa.current = m;
    encuadrado.current = false;
    return () => m.remove();
    // Solo al montar: el centro inicial no debe reiniciar el mapa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Zonas
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    const pintar = () => {
      const datos: GeoJSON.FeatureCollection = {
        type: "FeatureCollection",
        features: zonas.map((z) => ({ type: "Feature", geometry: z.area, properties: { nombre: z.nombre, color: z.color } })),
      };
      const fuente = m.getSource("zonas") as maplibregl.GeoJSONSource | undefined;
      if (fuente) fuente.setData(datos);
      else {
        m.addSource("zonas", { type: "geojson", data: datos });
        m.addLayer({ id: "zonas-relleno", type: "fill", source: "zonas", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.14 } });
        m.addLayer({ id: "zonas-borde", type: "line", source: "zonas", paint: { "line-color": ["get", "color"], "line-width": 1.5, "line-dasharray": [2, 1.5] } });
      }
    };
    if (m.isStyleLoaded()) pintar();
    else m.once("load", pintar);
  }, [zonas]);

  // Marcadores
  useEffect(() => {
    const m = mapa.current;
    if (!m) return;
    marcadores.current.forEach((x) => x.remove());
    marcadores.current = puntos.map((p) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = p.clase ?? "marcadorPlastesoro";
      if (p.activo) el.dataset.activo = "true";
      el.innerHTML = p.html;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        alPunto.current?.(p.id);
      });
      return new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(m);
    });
  }, [puntos]);

  // Mi ubicación
  useEffect(() => {
    const m = mapa.current;
    if (!m || !yo) return;
    if (!yoMarcador.current) {
      const el = document.createElement("span");
      el.className = "marcadorYo";
      yoMarcador.current = new maplibregl.Marker({ element: el }).setLngLat([yo.lng, yo.lat]).addTo(m);
    } else yoMarcador.current.setLngLat([yo.lng, yo.lat]);
  }, [yo]);

  // Encuadrar todos los puntos una sola vez por mapa
  useEffect(() => {
    const m = mapa.current;
    if (!m || !encuadrar || encuadrado.current || puntos.length < 2) return;
    encuadrado.current = true;
    const b = new maplibregl.LngLatBounds();
    puntos.forEach((p) => b.extend([p.lng, p.lat]));
    m.fitBounds(b, { padding: 60, maxZoom: 15, duration: 0 });
  }, [puntos, encuadrar]);

  // Centrar en el punto activo
  useEffect(() => {
    const activo = puntos.find((p) => p.activo);
    if (activo) mapa.current?.easeTo({ center: [activo.lng, activo.lat], zoom: Math.max(mapa.current.getZoom(), 14), duration: 600 });
  }, [puntos]);

  return <div ref={caja} className={className} style={{ width: "100%", height: "100%" }} />;
}
