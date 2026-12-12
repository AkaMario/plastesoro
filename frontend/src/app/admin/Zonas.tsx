"use client";

import { useState, type FormEvent } from "react";
import Mapa from "@/components/mapa/Mapa";
import { Boton, Campo, Encabezado, Entrada, Selector, Tarjeta, useAccion } from "@/components/ui";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import type { Zona } from "@/lib/tipos";
import { Lectura } from "./piezas";
import s from "./admin.module.css";

const RUTA = "/geo/zones";
const TIPOS: Record<string, { texto: string; color: string }> = {
  ESTABLECIMIENTO: { texto: "Establecimiento", color: "#2f8a1f" },
  PLAYA: { texto: "Playa", color: "#0d6b72" },
  CANO: { texto: "Caño", color: "#9a5d07" },
};

function poligono(texto: string): GeoJSON.Polygon {
  const coordenadas = texto.trim().split(/\n/).filter((linea) => linea.trim()).map((linea) => {
    const partes = linea.split(",").map((p) => p.trim());
    const [lng, lat] = partes.map(Number);
    if (partes.length !== 2 || partes.some((p) => !p) || !Number.isFinite(lng) || !Number.isFinite(lat)
      || Math.abs(lng) > 180 || Math.abs(lat) > 90) {
      throw new Error("Escribe una longitud y una latitud válidas por línea, separadas por coma.");
    }
    return [lng, lat];
  });
  if (new Set(coordenadas.map((p) => p.join(","))).size < 3) throw new Error("El polígono necesita al menos tres vértices distintos.");
  const primero = coordenadas[0];
  const ultimo = coordenadas.at(-1);
  if (primero[0] !== ultimo?.[0] || primero[1] !== ultimo?.[1]) coordenadas.push(primero);
  return { type: "Polygon", coordinates: [coordenadas] };
}

export default function Zonas() {
  const zonas = useConsulta<(Zona & { area: GeoJSON.Polygon | GeoJSON.MultiPolygon })[]>(RUTA);
  const [vertices, setVertices] = useState("");
  const guardar = useAccion(async (formulario: HTMLFormElement) => {
    const datos = new FormData(formulario);
    await api.post(RUTA, {
      name: String(datos.get("name")).trim(),
      kind: datos.get("kind"),
      multiplier: Number(datos.get("multiplier")),
      area: poligono(vertices),
    });
    formulario.reset();
    setVertices("");
    mutar(RUTA);
    mutar("/admin/actions");
  }, { ok: "Zona creada" });

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void guardar.ejecutar(e.currentTarget);
  }

  return (
    <div className={s.pila}>
      <Encabezado titulo="Zonas" />
      <div className={s.columnas}>
        <Tarjeta titulo="Cobertura">
          <div className={s.pila}>
            <div className={s.mapa}>
              <Mapa puntos={[]} zonas={zonas.datos?.map((z) => ({
                id: z.id, nombre: z.name, color: TIPOS[z.kind]?.color ?? "#03301f", area: z.area,
              }))} alClic={({ lng, lat }) => {
                if (guardar.enviando) return;
                const vertice = `${lng.toFixed(6)}, ${lat.toFixed(6)}`;
                setVertices((actual) => [actual.trim(), vertice].filter(Boolean).join("\n"));
              }} />
            </div>
            <Lectura consulta={zonas}>{(datos) => datos.length ? (
              <ul className={s.filas}>{datos.map((z) => (
                <li key={z.id}><strong>{z.name}</strong><p>{TIPOS[z.kind]?.texto ?? z.kind} · ×{z.multiplier}</p></li>
              ))}</ul>
            ) : <p>Todavía no se han creado zonas.</p>}</Lectura>
          </div>
        </Tarjeta>
        <Tarjeta titulo="Nueva zona">
          <form onSubmit={enviar} className={s.formulario}>
            <Campo etiqueta="Nombre"><Entrada name="name" required minLength={2} maxLength={120} /></Campo>
            <Campo etiqueta="Tipo">
              <Selector name="kind">{Object.entries(TIPOS).map(([valor, tipo]) => <option key={valor} value={valor}>{tipo.texto}</option>)}</Selector>
            </Campo>
            <Campo etiqueta="Multiplicador de tarifa">
              <Entrada type="number" name="multiplier" required min={0.01} max={10} step="0.01" defaultValue={1} />
            </Campo>
            <Campo etiqueta="Vértices del polígono" ayuda="Haz clic en el mapa en orden o escribe una coordenada por línea (longitud, latitud). El polígono se cierra al guardar.">
              <textarea className={s.textarea} rows={6} required value={vertices} onChange={(e) => setVertices(e.target.value)} />
            </Campo>
            <div><Boton type="submit" cargando={guardar.enviando}>Crear zona</Boton></div>
          </form>
        </Tarjeta>
      </div>
    </div>
  );
}
