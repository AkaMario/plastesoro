// Descarga de OpenStreetMap (API Overpass) los lugares de Cartagena que atraen residuos: centros
// comerciales, parques, playas, cuerpos de agua y avenidas principales. Se corre una vez y deja un
// JSON liviano en public/datos/ para la capa de zonas prioritarias.
// Uso: node scripts/lugares-osm.mjs
import { writeFileSync } from "node:fs";

const BBOX = "10.32,-75.58,10.47,-75.46";
const q = `[out:json][timeout:90];
(
  nwr["shop"~"^(mall|supermarket|department_store)$"](${BBOX});
  nwr["amenity"~"^(marketplace|bus_station)$"](${BBOX});
  nwr["building"="retail"]["name"](${BBOX});
  nwr["leisure"~"^(park|recreation_ground|garden)$"](${BBOX});
  nwr["place"="square"](${BBOX});
  nwr["natural"="beach"](${BBOX});
  nwr["natural"="water"](${BBOX});
  nwr["water"~"lagoon|river|canal"](${BBOX});
  way["waterway"~"canal|river|stream"](${BBOX});
  way["highway"~"^(trunk|primary)$"](${BBOX});
);
out center geom;`;

const r = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "plastesoro-mapa/1.0" },
  body: "data=" + encodeURIComponent(q),
});
if (!r.ok) throw new Error(`Overpass ${r.status}`);
const { elements } = await r.json();

const tipo = (t) =>
  t.amenity === "marketplace" ? "mercado" : t.amenity === "bus_station" ? "transporte" :
  t.shop || t.building === "retail" ? "comercial" : t.leisure || t.place === "square" ? "parque" : t.natural === "beach" ? "playa" : t.highway ? "via" : "agua";
const r5 = (x) => Math.round(x * 1e5) / 1e5;
const lugares = [];
const vias = [];
const aguas = [];
for (const e of elements) {
  const t = tipo(e.tags ?? {});
  if (t === "via") {
    // puntos cada ~150 m a lo largo de la avenida
    const g = e.geometry ?? [];
    let acc = 0;
    for (let i = 1; i < g.length; i++) {
      const d = Math.hypot(g[i].lat - g[i - 1].lat, g[i].lon - g[i - 1].lon) * 111000;
      acc += d;
      if (acc >= 150) {
        vias.push([r5(g[i].lat), r5(g[i].lon)]);
        acc = 0;
      }
    }
    continue;
  }
  if (t === "agua" && e.geometry) {
    // orillas: puntos cada ~250 m (la basura se acumula en el borde, no en el centro)
    let acc = 250;
    for (let i = 1; i < e.geometry.length; i++) {
      const a = e.geometry[i - 1], b = e.geometry[i];
      acc += Math.hypot(b.lat - a.lat, b.lon - a.lon) * 111000;
      if (acc >= 250) {
        aguas.push([r5(b.lat), r5(b.lon)]);
        acc = 0;
      }
    }
  }
  const c = e.center ?? (e.lat != null ? { lat: e.lat, lon: e.lon } : null);
  if (!c) continue;
  const nombre = e.tags?.name;
  if (t === "agua" && !nombre) continue;
  const generico = { comercial: "Comercio", parque: "Parque", playa: "Playa", mercado: "Mercado", transporte: "Terminal" };
  lugares.push({ t, n: nombre ?? generico[t], lat: r5(c.lat), lng: r5(c.lon) });
}
const salida = { fuente: "© OpenStreetMap (ODbL)", fecha: new Date().toISOString().slice(0, 10), lugares, vias, aguas };
writeFileSync(new URL("../public/datos/cartagena-lugares.json", import.meta.url), JSON.stringify(salida));
const cuenta = lugares.reduce((m, l) => ((m[l.t] = (m[l.t] ?? 0) + 1), m), {});
console.log("lugares", cuenta, "puntos de via", vias.length, "orillas", aguas.length);
