"use client";
// Lote visto por la empresa: recorrido, pesos y depósitos. Si el saco espera recolección, se puede
// despachar a mano (flota propia o red abierta).
import { useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, History, Truck, XCircle } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { ESTADO_LOTE, infoPolimero, cop, fecha, haceCuanto, num, peso } from "@/lib/formato";
import type { EventoLote, Inspeccion, Lote } from "@/lib/tipos";
import { Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Insignia, Tarjeta, useAccion } from "@/components/ui";
import { LineaLote } from "@/components/reciclador/piezas";
import { ChipPolimero } from "@/components/consola/piezas";
import s from "@/components/consola/consola.module.css";

const QUE_SIGUE: Record<Lote["state"], string> = {
  CAPTURED_PENDING_AUDIT: "El bloque sigue recibiendo plástico. Al llegar al 80 % se sella con precinto.",
  BLOCK_LOCKED_AWAITING_PICKUP: "El saco está sellado esperando recolección. Si nadie la tomó, despáchala.",
  IN_TRANSIT: "Va en camión hacia el Punto 2, donde lo pesan y auditan.",
  AUDITED_APPROVED: "Aprobado en el Punto 2. Falta la liquidación a los recicladores.",
  SETTLED: "Liquidado: los recicladores recibieron su pago completo.",
  DISPUTED: "En disputa en el Punto 2: se reinspecciona antes de pagar.",
  REJECTED: "Rechazado por material no apto. No cuenta para el certificado.",
};

export default function LoteEmpresa() {
  const { id } = useParams<{ id: string }>();
  const lote = useConsulta<Lote>(`/lots/${id}`, { cadaMs: 10000 });
  const historia = useConsulta<EventoLote[]>(`/lots/${id}/history`, { cadaMs: 20000 });
  const inspecciones = useConsulta<Inspeccion[]>(`/lots/${id}/inspections`, { cadaMs: 20000 });
  const despachar = useAccion(
    async () => {
      await api.post("/logistics/dispatch", { lotId: id });
      mutar(`/lots/${id}`);
      mutar("/pickup-orders");
    },
    { ok: "Recolección despachada: ya la ven los conductores" },
  );

  const usuario = useUsuario();
  const l = lote.datos;
  const puedeDisputar = usuario.role === "B2B_ADMIN" || usuario.role === "PLATFORM_ADMIN";
  const deps = l?.deposits ?? [];
  const neto = l?.audited_net_weight_g;

  return (
    <div className={s.pila}>
      <Encabezado
        volver={{ href: "/b2b/lotes", texto: "Lotes" }}
        titulo={l ? (l.seal_code ?? `Lote #${l.id.slice(0, 8)}`) : "Lote"}
        sub={l ? `${l.node_code} · bloque ${l.block_level} · ${infoPolimero(l.polymer).nombre}` : undefined}
        accion={
          l && (
            <Insignia tono={ESTADO_LOTE[l.state]?.tono} punto>
              {ESTADO_LOTE[l.state]?.etiqueta}
            </Insignia>
          )
        }
      />
      <CajaError error={lote.error} reintentar={lote.recargar} />
      {lote.cargando && <Esqueleto alto={420} radio={20} />}

      {l && (
        <div className={s.detalle}>
          <div className={s.detallePrincipal}>
            <div className={s.cifras}>
              <Cifra etiqueta="Estimado en garita" valor={peso(l.estimated_weight_g)} />
              <Cifra etiqueta="Neto auditado" valor={neto != null ? peso(neto) : "—"} />
              <Cifra etiqueta="Pureza" valor={l.purity != null ? `${Math.round(Number(l.purity) * 100)} %` : "—"} />
              <Cifra etiqueta="Depósitos" valor={num(deps.length)} />
            </div>
            <Tarjeta titulo="Recorrido del lote">
              <CajaError error={historia.error} reintentar={historia.recargar} />
              <LineaLote lote={l} eventos={historia.datos} />
            </Tarjeta>
            <Tarjeta titulo="Depósitos" relleno={false} className={s.tarjetaTabla}>
              <div className={s.tablaCaja}>
                <table className={s.tabla}>
                  <thead>
                    <tr>
                      <th>Polímero</th>
                      <th className={s.num}>Peso</th>
                      <th className={s.num}>Pagado al reciclador</th>
                      <th>Capturado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deps.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <ChipPolimero p={d.polymer ?? l.polymer} />
                        </td>
                        <td className={s.num}>{peso(d.weight_g)}</td>
                        <td className={s.num}>{cop(d.value_cop)}</td>
                        <td className={s.tenue}>{haceCuanto(d.captured_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {deps.length === 0 && <p className={s.tablaVacia}>Este lote no tiene depósitos aceptados.</p>}
            </Tarjeta>
          </div>

          <aside className={s.detalleLado}>
            <Tarjeta titulo="Qué sigue">
              <p className={s.tenue} style={{ margin: 0 }}>
                {QUE_SIGUE[l.state]}
              </p>
              {l.state === "BLOCK_LOCKED_AWAITING_PICKUP" && (
                <Boton ancho icono={<Truck size={17} />} cargando={despachar.enviando} onClick={() => despachar.ejecutar()} style={{ marginTop: 14 }}>
                  Despachar recolección
                </Boton>
              )}
              {l.state === "SETTLED" && neto != null && (
                <p style={{ margin: "12px 0 0", fontWeight: 700 }}>Suma {peso(neto)} a tu certificado Ley REP de {l.settled_at?.slice(0, 7)}.</p>
              )}
            </Tarjeta>
            {l.state === "CAPTURED_PENDING_AUDIT" && <AccionLote key={`${l.id}:sellar`} lote={l} operacion="lock" />}
            {puedeDisputar && (
              l.state === "CAPTURED_PENDING_AUDIT" || l.state === "BLOCK_LOCKED_AWAITING_PICKUP" || l.state === "IN_TRANSIT"
            ) && <AccionLote key={`${l.id}:disputar`} lote={l} operacion="dispute" />}
            <Tarjeta titulo="Inspecciones">
              <CajaError error={inspecciones.error} reintentar={inspecciones.recargar} />
              {inspecciones.cargando && <Esqueleto alto={44} />}
              {inspecciones.datos?.length === 0 && <p className={s.tenue}>Aún no se ha inspeccionado.</p>}
              <ul className={s.inspecciones}>
                {(inspecciones.datos ?? []).map((i) => (
                  <li key={i.id} data-ok={i.approved || undefined}>
                    {i.approved ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                    <span>
                      <strong>
                        {i.kind === "REINSPECTION" ? "Reinspección" : "Auditoría"} · {i.approved ? "aprobada" : "rechazada"}
                      </strong>
                      <small>
                        {i.net_weight_g != null && `${peso(i.net_weight_g)} · `}
                        {fecha(i.created_at)}
                      </small>
                      {i.reason && <small>«{i.reason}»</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
            <Tarjeta titulo="Historia">
              <ul className={s.historia}>
                {(historia.datos ?? []).map((e) => (
                  <li key={e.id}>
                    <History size={14} />
                    <span>
                      <b>{ESTADO_LOTE[e.to_state]?.etiqueta ?? e.to_state}</b>
                    </span>
                    <small>{haceCuanto(e.created_at)}</small>
                    {typeof e.payload?.reason === "string" && e.to_state === "DISPUTED" && <small>{e.payload.reason}</small>}
                  </li>
                ))}
              </ul>
            </Tarjeta>
          </aside>
        </div>
      )}
    </div>
  );
}

function Cifra({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className={s.cifra}>
      <small>{etiqueta}</small>
      <strong>{valor}</strong>
    </div>
  );
}

function AccionLote({ lote, operacion }: { lote: Lote; operacion: "lock" | "dispute" }) {
  const usuario = useUsuario();
  const [valor, setValor] = useState("");
  const sellar = operacion === "lock";
  const titulo = sellar ? "Sellar bloque" : "Abrir disputa";
  const accion = useAccion(async () => {
    const dato = valor.trim();
    await api.post(`/lots/${lote.id}/${operacion}`,
      sellar ? { sealCode: dato, actorUserId: usuario.id } : { reason: dato, actorUserId: usuario.id });
    mutar("/lots");
    mutar("/nodes");
    mutar("/pickup-orders");
    mutar("/alerts");
  }, { ok: sellar ? "Bloque sellado" : "Disputa abierta" });

  return (
    <Tarjeta titulo={titulo}>
      <form className={s.pila} onSubmit={(e) => { e.preventDefault(); void accion.ejecutar(); }}>
        <Campo etiqueta={sellar ? "Código del precinto" : "Motivo de la disputa"}>
          {sellar ? <Entrada value={valor} onChange={(e) => setValor(e.target.value)} required maxLength={80} />
            : <textarea className={s.textarea} value={valor} onChange={(e) => setValor(e.target.value)} required maxLength={500} rows={3} />}
        </Campo>
        <Boton type="submit" ancho variante={sellar ? "primario" : "secundario"} cargando={accion.enviando}
          disabled={valor.trim().length < (sellar ? 4 : 3)}>{titulo}</Boton>
      </form>
    </Tarjeta>
  );
}
