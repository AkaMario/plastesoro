"use client";
// Bandeja de notificaciones del usuario (todos los roles con cuenta).
import { useState } from "react";
import { Bell, BellRing, CheckCheck, Flame, Landmark, Package, ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { haceCuanto } from "@/lib/formato";
import type { Notificacion } from "@/lib/tipos";
import { Boton, CajaError, Encabezado, Esqueleto, Segmentos, Tarjeta, Vacio } from "@/components/ui";
import s from "./cuenta.module.css";

function icono(kind: string) {
  const k = kind.toUpperCase();
  if (k.includes("STREAK") || k.includes("RACHA")) return <Flame size={18} />;
  if (k.includes("PAYOUT") || k.includes("RETIRO")) return <Landmark size={18} />;
  if (k.includes("KYC") || k.includes("VERIF")) return <ShieldCheck size={18} />;
  if (k.includes("LOT") || k.includes("DEPOSIT")) return <Package size={18} />;
  return <BellRing size={18} />;
}

export default function Notificaciones() {
  const u = useUsuario();
  const [filtro, setFiltro] = useState<"todas" | "nuevas">("todas");
  const clave = `/users/${u.id}/notifications?limit=50${filtro === "nuevas" ? "&unreadOnly=true" : ""}`;
  const { datos, error, cargando, recargar } = useConsulta<Notificacion[]>(clave, { cadaMs: 20000 });
  const [marcando, setMarcando] = useState(false);
  const sinLeer = datos?.filter((n) => !n.read_at) ?? [];

  async function leer(ids: string[]) {
    await Promise.allSettled(ids.map((id) => api.post(`/notifications/${id}/read`)));
    mutar(`/users/${u.id}/notifications`);
  }

  return (
    <div className={s.pila}>
      <Encabezado
        titulo="Notificaciones"
        accion={
          sinLeer.length > 0 && (
            <Boton
              variante="fantasma"
              tamano="chico"
              icono={<CheckCheck size={16} />}
              cargando={marcando}
              onClick={async () => {
                setMarcando(true);
                await leer(sinLeer.map((n) => n.id));
                setMarcando(false);
              }}
            >
              Marcar leídas
            </Boton>
          )
        }
      />
      <Segmentos
        etiqueta="Filtro"
        valor={filtro}
        onCambio={setFiltro}
        opciones={[
          { valor: "todas", texto: "Todas" },
          { valor: "nuevas", texto: "Sin leer" },
        ]}
      />
      <CajaError error={error} reintentar={recargar} />
      <Tarjeta relleno={false}>
        {cargando ? (
          <div style={{ padding: 18 }}>
            <Esqueleto alto={200} />
          </div>
        ) : datos?.length ? (
          <ul className={s.notis}>
            {datos.map((n) => (
              <li key={n.id} data-nueva={!n.read_at || undefined} onClick={() => !n.read_at && leer([n.id])}>
                <span className={s.notiIcono}>{icono(n.kind)}</span>
                <div>
                  <strong>{n.title}</strong>
                  {n.body && <p>{n.body}</p>}
                  <small>{haceCuanto(n.created_at)}</small>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Vacio icono={<Bell size={22} />} titulo={filtro === "nuevas" ? "Estás al día" : "Sin notificaciones"} texto="Aquí te avisamos de pagos, retiros, rachas y del avance de tus lotes." />
        )}
      </Tarjeta>
    </div>
  );
}
