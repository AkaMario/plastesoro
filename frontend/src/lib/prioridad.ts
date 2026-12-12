// Zonas prioritarias de residuos: dónde es más probable que se acumule plástico en Cartagena.
// Versión 1 (sin reportes de basura todavía): combina lugares reales de OpenStreetMap
// (comercios, mercados, terminales, parques y plazas, playas, orillas de agua y avenidas
// principales) con el llenado de las canecas que ya existen. El resultado es un mapa de calor y
// una lista de celdas «rojas» con el porqué. Pesos ajustables abajo.
import { metrosEntre } from "./formato";

export type TipoLugar = "comercial" | "mercado" | "transporte" | "parque" | "playa" | "agua";
export type Lugar = { t: TipoLugar; n: string; lat: number; lng: number };
export type DatosLugares = { fuente: string; fecha: string; lugares: Lugar[]; vias: [number, number][]; aguas: [number, number][] };

/** Cuánto residuo atrae cada tipo de lugar y hasta dónde llega su efecto (m). */
const PESO: Record<Exclude<TipoLugar, "agua">, { p: number; r: number }> = {
  mercado: { p: 3, r: 450 },
  transporte: { p: 2, r: 350 },
  playa: { p: 2.5, r: 500 },
  comercial: { p: 1, r: 300 },
  parque: { p: 1.5, r: 300 },
};
const ORILLA = { p: 0.35, r: 220 };
const VIA = { p: 0.3, r: 160 };

export const NOMBRE_TIPO: Record<TipoLugar, string> = {
  comercial: "Comercio",
  mercado: "Mercado",
  transporte: "Terminal",
  parque: "Zona verde",
  playa: "Playa",
  agua: "Cuerpo de agua",
};

export type Celda = {
  lat: number;
  lng: number;
  /** 0 a 1, relativo a la celda más alta. */
  peso: number;
  motivos: string[];
  cerca: string | null;
};

/** Qué cuenta en el cálculo. Sale de la consulta escrita (ver `interpretarConsulta`). */
export type Filtro = { tipos: Set<TipoLugar>; soloConAvenida: boolean; conLlenado: boolean };
export const FILTRO_TODO: Filtro = {
  tipos: new Set<TipoLugar>(["comercial", "mercado", "transporte", "parque", "playa", "agua"]),
  soloConAvenida: false,
  conLlenado: true,
};

const PALABRAS: [RegExp, TipoLugar][] = [
  [/centros? comercial|comercio|supermercado|mall|tienda|almac[eé]n/, "comercial"],
  [/mercado|bazurto|plaza de mercado/, "mercado"],
  [/terminal|transporte|bus|paradero|estaci[oó]n/, "transporte"],
  [/zonas? verdes?|parques?|plazas?|jard[ií]n/, "parque"],
  [/playas?|costa|litoral/, "playa"],
  [/agua|ca[ñn]os?|ci[eé]nagas?|r[ií]os?|lagunas?|canal|bah[ií]a|laguito|orilla/, "agua"],
];

/**
 * Convierte una consulta en español en un filtro. Ejemplo: «centros comerciales, zonas verdes y
 * cuerpos de agua con avenidas cerca» → comercios + parques + agua, y solo celdas junto a una avenida.
 * Se resuelve en el navegador por palabras clave (sin enviar el texto a ningún servicio).
 */
export function interpretarConsulta(texto: string): Filtro & { entendido: string[] } {
  const t = texto.toLowerCase();
  const tipos = new Set<TipoLugar>();
  for (const [re, tipo] of PALABRAS) if (re.test(t)) tipos.add(tipo);
  const soloConAvenida = /avenida|v[ií]as? principal|cerca de (la )?v[ií]a|tr[aá]fico|autopista|troncal/.test(t);
  const conLlenado = !/sin (las )?canecas/.test(t);
  const todos = tipos.size === 0;
  const f = todos ? new Set(FILTRO_TODO.tipos) : tipos;
  const entendido = [...f].map((x) => NOMBRE_TIPO[x]);
  if (soloConAvenida) entendido.push("con avenida cerca");
  return { tipos: f, soloConAvenida, conLlenado, entendido };
}

const cae = (d: number, r: number) => (d > r * 2 ? 0 : Math.exp(-d / r));
/** Descarte rápido antes de calcular la distancia real (~1 km en grados). */
const lejos = (a: { lat: number; lng: number }, lat: number, lng: number) => Math.abs(a.lat - lat) > 0.01 || Math.abs(a.lng - lng) > 0.01;

export function calcularPrioridad(
  d: DatosLugares,
  canecas: { lat: number; lng: number; llenado: number }[] = [],
  filtro: Filtro = FILTRO_TODO,
): Celda[] {
  // El calor se evalúa sobre puntos reales del mapa (avenidas, orillas y los propios lugares), no
  // sobre una cuadrícula: así la mancha roja sigue el trazado de las calles y de los caños.
  const muestras: [number, number][] = [
    ...d.vias,
    ...(filtro.tipos.has("agua") ? d.aguas : []),
    ...d.lugares.filter((l) => l.t !== "agua" && filtro.tipos.has(l.t)).map((l) => [l.lat, l.lng] as [number, number]),
  ];
  const celdas: (Celda & { bruto: number })[] = [];
  for (const [lat, lng] of muestras)
    {
      const c = { lat, lng };
      let lugares = 0;
      let mejor: { n: string; v: number } | null = null;
      const tipos = new Set<string>();
      for (const l of d.lugares) {
        if (l.t === "agua" || !filtro.tipos.has(l.t) || lejos(c, l.lat, l.lng)) continue;
        const k = PESO[l.t];
        const v = k.p * cae(metrosEntre(c, l), k.r);
        if (v > 0.05) {
          lugares += v;
          tipos.add(NOMBRE_TIPO[l.t]);
          // para nombrar la zona se prefiere un lugar reconocible antes que un paradero
          const vr = l.t === "transporte" ? v * 0.3 : v;
          if (!mejor || vr > mejor.v) mejor = { n: l.n, v: vr };
        }
      }
      let agua = 0;
      if (filtro.tipos.has("agua")) for (const [la, lo] of d.aguas) if (!lejos(c, la, lo)) agua += ORILLA.p * cae(metrosEntre(c, { lat: la, lng: lo }), ORILLA.r);
      let via = 0;
      for (const [la, lo] of d.vias) if (!lejos(c, la, lo)) via += VIA.p * cae(metrosEntre(c, { lat: la, lng: lo }), VIA.r);
      let llenado = 0;
      if (filtro.conLlenado) for (const k of canecas) llenado += 2 * k.llenado * cae(metrosEntre(c, k), 300);
      agua = Math.min(agua, 2.5);
      via = Math.min(via, 1.5);
      // los lugares y las orillas generan el residuo; una avenida cerca lo multiplica (más gente y más arrastre)
      // «con avenidas cerca»: sin avenida al lado la celda no cuenta
      const bruto = filtro.soloConAvenida ? (via < 0.3 ? 0 : (lugares + agua) * via) : (lugares + agua) * (0.45 + via) + llenado;
      if (bruto < 0.15) continue;
      const motivos: string[] = [...tipos];
      if (agua > 0.4) motivos.push("Orilla de agua");
      if (via > 0.5) motivos.push("Avenida principal");
      if (llenado > 0.6) motivos.push("Canecas llenándose rápido");
      celdas.push({ lat, lng, peso: 0, bruto, motivos, cerca: mejor?.n ?? null });
    }
  // raíz cuadrada: las zonas medias también se ven (si no, solo brilla la más alta)
  const max = Math.max(0.001, ...celdas.map((c) => c.bruto));
  return celdas.map(({ bruto, ...c }) => ({ ...c, peso: Math.min(1, Math.sqrt(bruto / max)) }));
}

/** Las celdas más rojas, separadas al menos `minM` metros entre sí. */
export function zonasRojas(celdas: Celda[], cuantas = 6, minM = 700) {
  const orden = [...celdas].sort((a, b) => b.peso - a.peso);
  const out: Celda[] = [];
  for (const c of orden) {
    if (out.length >= cuantas) break;
    if (out.every((o) => metrosEntre(o, c) >= minM)) out.push(c);
  }
  return out;
}
