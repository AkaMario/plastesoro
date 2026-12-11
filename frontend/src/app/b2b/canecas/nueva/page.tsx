"use client";
// Nueva caneca: datos, ubicación (clic en el mapa) y polímero de cada bloque. Queda «por activar»;
// al activarla se cobra la instalación y aparece en el mapa de los recicladores.
import { useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { MapPin, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { mutar } from "@/lib/consulta";
import { POLIMERO } from "@/lib/formato";
import { CARTAGENA } from "@/lib/ubicacion";
import type { Nodo, Polimero } from "@/lib/tipos";
import { Boton, Campo, Encabezado, Entrada, Selector, Tarjeta, useAccion } from "@/components/ui";
import { useOrgId } from "@/components/b2b/piezas";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <div className={s.mapa} /> });
const OPCIONES: Polimero[] = ["PET", "HDPE", "PP", "LDPE"];

export default function NuevaCaneca() {
  const org = useOrgId();
  const router = useRouter();
  const [codigo, setCodigo] = useState("CTG-");
  const [nombre, setNombre] = useState("");
  const [pos, setPos] = useState<{ lat: number; lng: number }>(CARTAGENA);
  const [bloques, setBloques] = useState<Polimero[]>(["PET", "HDPE", "PP", "LDPE"]);

  const crear = useAccion(
    async () => {
      const n = await api.post<Nodo>("/nodes", {
        code: codigo.trim().toUpperCase(),
        name: nombre.trim(),
        organizationId: org,
        lat: pos.lat,
        lng: pos.lng,
        blocks: bloques.map((p, i) => ({ level: i + 1, polymer: p })),
      });
      mutar("/nodes?");
      router.push(`/b2b/canecas/${n.id}`);
    },
    { ok: "Caneca creada. Actívala cuando esté instalada." },
  );

  const valido = codigo.trim().length >= 4 && nombre.trim().length >= 2;

  return (
    <div className={c.pila}>
      <Encabezado volver={{ href: "/b2b/canecas", texto: "Canecas" }} titulo="Nueva caneca" sub="Toca el mapa para ubicarla. La zona y su multiplicador se asignan solos según el punto." />
      <div className={s.mapaSplit}>
        <div className={s.mapa}>
          <Mapa puntos={[{ id: "nueva", lat: pos.lat, lng: pos.lng, html: "<span>+</span>", activo: true }]} alClic={setPos} />
        </div>
        <Tarjeta titulo="Datos de la caneca">
          <div className={s.form}>
            <div className={s.fila2}>
              <Campo etiqueta="Código">
                <Entrada value={codigo} onChange={(e) => setCodigo(e.target.value)} className={c.mono} />
              </Campo>
              <Campo etiqueta="Nombre">
                <Entrada value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Muelle de La Bodeguita" />
              </Campo>
            </div>
            <Campo etiqueta="Ubicación" ayuda="Toca el mapa para moverla.">
              <span className={c.mono} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <MapPin size={15} /> {pos.lat.toFixed(5)}, {pos.lng.toFixed(5)}
              </span>
            </Campo>
            <div className={s.fila2}>
              {bloques.map((p, i) => (
                <Campo key={i} etiqueta={`Bloque ${i + 1}`}>
                  <Selector value={p} onChange={(e) => setBloques((b) => b.map((x, j) => (j === i ? (e.target.value as Polimero) : x)))}>
                    {OPCIONES.map((o) => (
                      <option key={o} value={o}>
                        {POLIMERO[o].nombre}
                      </option>
                    ))}
                  </Selector>
                </Campo>
              ))}
            </div>
            <Boton ancho icono={<Plus size={17} />} disabled={!valido} cargando={crear.enviando} onClick={() => crear.ejecutar()}>
              Crear caneca
            </Boton>
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}
