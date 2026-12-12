"use client";
// Seguimiento de un lote "tipo paquete": del depósito al pago, con mi parte del lote.
// Nota: con AUTH_ENABLED=true la API aún no deja a CITIZEN leer GET /lots/:id (hueco anotado
// en docs/FRONTEND.md); hoy funciona porque el login está apagado.
import { useParams } from "next/navigation";
import { MapPin, Scale, Tag } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { ESTADO_LOTE, cop, fecha, infoPolimero, peso } from "@/lib/formato";
import type { EventoLote, Lote } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Fila, Lista, Tarjeta } from "@/components/ui";
import { InsigniaLote, LineaLote } from "@/components/reciclador/piezas";
import s from "../../app.module.css";

export default function SeguimientoLote() {
  const { id } = useParams<{ id: string }>();
  const u = useUsuario();
  const lote = useConsulta<Lote>(`/lots/${id}`, { cadaMs: 10000 });
  const eventos = useConsulta<EventoLote[]>(`/lots/${id}/history`, { cadaMs: 20000 });
  const l = lote.datos;
  const mios = l?.deposits?.filter((d) => d.user_id === u.id) ?? [];
  const miValor = mios.reduce((a, d) => a + Number(d.value_cop), 0);
  const miPeso = mios.reduce((a, d) => a + Number(d.weight_g ?? 0), 0);
  const info = l ? ESTADO_LOTE[l.state] : null;

  return (
    <div className={s.pila}>
      <Encabezado titulo="Tu lote" volver={{ href: "/app/depositos", texto: "Mis depósitos" }} accion={l && <InsigniaLote estado={l.state} />} />
      <CajaError error={lote.error} reintentar={lote.recargar} />
      {!l ? (
        <Esqueleto alto={360} radio={20} />
      ) : (
        <>
          <section className={s.loteCabeza}>
            <span className={s.loteChip} style={{ background: infoPolimero(l.polymer).color }}>
              {infoPolimero(l.polymer).nombre}
            </span>
            <p>{info?.detalle}</p>
            <div className={s.resumen3}>
              <div>
                <span>Tu parte</span>
                <strong>{peso(miPeso)}</strong>
              </div>
              <div>
                <span>Tu valor</span>
                <strong>{cop(miValor)}</strong>
              </div>
              <div>
                <span>Lote</span>
                <strong>{peso(l.audited_net_weight_g ?? l.estimated_weight_g)}</strong>
              </div>
            </div>
          </section>

          <Tarjeta titulo="Recorrido">
            <LineaLote lote={l} eventos={eventos.datos} />
          </Tarjeta>

          <Tarjeta titulo="Detalles">
            <Lista>
              <Fila icono={<MapPin size={18} />} titulo={`Caneca ${l.node_code}`} sub={`Bloque ${l.block_level} · abierto ${fecha(l.opened_at ?? l.created_at)}`} />
              {l.seal_code && <Fila icono={<Tag size={18} />} titulo={`Precinto ${l.seal_code}`} sub={l.locked_at ? `Sellado ${fecha(l.locked_at)}` : undefined} />}
              {l.audited_net_weight_g != null && (
                <Fila icono={<Scale size={18} />} titulo={`Peso neto auditado ${peso(l.audited_net_weight_g)}`} sub={l.purity != null ? `Pureza ${Math.round(Number(l.purity) * 100)} %` : undefined} />
              )}
            </Lista>
          </Tarjeta>
        </>
      )}
    </div>
  );
}
