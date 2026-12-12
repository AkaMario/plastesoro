"use client";
// Auditoría de un lote: se pesa el saco, se estima la pureza y se aprueba (el pago se reparte solo)
// o se rechaza marcando los depósitos infractores (solo ellos pierden confianza).
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Camera, CheckCircle2, Coins, History, Scale, ShieldAlert, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { useUsuario } from "@/lib/sesion";
import { ESTADO_LOTE, infoPolimero, cop, fecha, haceCuanto, num, peso } from "@/lib/formato";
import type { EventoLote, Inspeccion, Lote } from "@/lib/tipos";
import { Boton, CajaError, Campo, Encabezado, Entrada, Esqueleto, Insignia, Segmentos, Tarjeta, useAccion } from "@/components/ui";
import { LineaLote } from "@/components/reciclador/piezas";
import { ChipPolimero } from "@/components/consola/piezas";
import s from "@/components/consola/consola.module.css";

export default function AuditarLote() {
  const { id } = useParams<{ id: string }>();
  const lote = useConsulta<Lote>(`/lots/${id}`, { cadaMs: 8000 });
  const historia = useConsulta<EventoLote[]>(`/lots/${id}/history`, { cadaMs: 15000 });
  const inspecciones = useConsulta<Inspeccion[]>(`/lots/${id}/inspections`, { cadaMs: 15000 });
  const [marcados, setMarcados] = useState<Set<string>>(new Set());

  const l = lote.datos;
  const auditable = l?.state === "IN_TRANSIT" || l?.state === "DISPUTED";
  const deps = l?.deposits ?? [];
  const totalCop = deps.reduce((a, d) => a + Number(d.value_cop ?? 0), 0);
  const recicladores = new Set(deps.map((d) => d.user_id).filter(Boolean)).size;

  return (
    <div className={s.pila}>
      <Encabezado
        volver={{ href: "/p2/lotes", texto: "Lotes" }}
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
              <Cifra etiqueta="Peso estimado" valor={peso(l.estimated_weight_g)} />
              <Cifra etiqueta="Depósitos" valor={num(deps.length)} />
              <Cifra etiqueta="Recicladores" valor={num(recicladores)} />
              <Cifra etiqueta="Valor estimado" valor={cop(totalCop)} />
            </div>

            <Tarjeta titulo="Depósitos del lote" relleno={false} className={s.tarjetaTabla}>
              {auditable && <p className={s.ayudaTabla}>Si vas a rechazar, marca solo los depósitos con material no apto: los demás no pierden confianza.</p>}
              <div className={s.tablaCaja}>
                <table className={s.tabla}>
                  <thead>
                    <tr>
                      {auditable && <th aria-label="Marcar" />}
                      <th>Reciclador</th>
                      <th>Polímero</th>
                      <th className={s.num}>Peso</th>
                      <th className={s.num}>Valor</th>
                      <th className={s.num}>Adelanto</th>
                      <th>Capturado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deps.map((d) => (
                      <tr key={d.id} data-marcado={marcados.has(d.id) || undefined}>
                        {auditable && (
                          <td>
                            <input
                              type="checkbox"
                              aria-label="Marcar como infractor"
                              checked={marcados.has(d.id)}
                              onChange={(e) =>
                                setMarcados((m) => {
                                  const n = new Set(m);
                                  if (e.target.checked) n.add(d.id);
                                  else n.delete(d.id);
                                  return n;
                                })
                              }
                            />
                          </td>
                        )}
                        <td className={s.mono}>{d.user_id ? `···${d.user_id.slice(-6)}` : "Anónimo"}</td>
                        <td>
                          <ChipPolimero p={d.polymer ?? l.polymer} />
                        </td>
                        <td className={s.num}>{peso(d.weight_g)}</td>
                        <td className={s.num}>{cop(d.value_cop)}</td>
                        <td className={s.num}>{cop(d.advance_cop)}</td>
                        <td className={s.tenue}>{haceCuanto(d.captured_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {deps.length === 0 && <p className={s.tablaVacia}>Este lote no tiene depósitos aceptados.</p>}
            </Tarjeta>

            <Tarjeta titulo="Recorrido del lote">
              <CajaError error={historia.error} reintentar={historia.recargar} />
              <LineaLote lote={l} eventos={historia.datos} />
            </Tarjeta>
          </div>

          <aside className={s.detalleLado}>
            {auditable ? (
              <PanelAuditoria key={`${l.id}:${l.state}`} lote={l} marcados={[...marcados]} onListo={() => setMarcados(new Set())} />
            ) : (
              <PanelEstado lote={l} />
            )}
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
                        {i.purity != null && `pureza ${Math.round(Number(i.purity) * 100)} % · `}
                        {fecha(i.created_at)}
                      </small>
                      {i.reason && <small>«{i.reason}»</small>}
                    </span>
                  </li>
                ))}
              </ul>
            </Tarjeta>
            <Tarjeta titulo="Historia (FSM)">
              <ul className={s.historia}>
                {(historia.datos ?? []).map((e) => (
                  <li key={e.id}>
                    <History size={14} />
                    <span>
                      {e.from_state ? `${ESTADO_LOTE[e.from_state]?.etiqueta} → ` : ""}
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

/* ------------------------------------------------------------------ auditar */
function PanelAuditoria({ lote, marcados, onListo }: { lote: Lote; marcados: string[]; onListo: () => void }) {
  const u = useUsuario();
  const [decision, setDecision] = useState<"aprobar" | "rechazar">("aprobar");
  const [kg, setKg] = useState(() => (lote.estimated_weight_g ? (lote.estimated_weight_g / 1000).toFixed(2) : ""));
  const [pureza, setPureza] = useState(95);
  const [motivo, setMotivo] = useState("");
  const gramos = Math.round(Number(kg.replace(",", ".")) * 1000);
  const diferencia = lote.estimated_weight_g ? (gramos - lote.estimated_weight_g) / lote.estimated_weight_g : 0;
  const valido = decision === "aprobar" ? Number.isSafeInteger(gramos) && gramos > 0 : motivo.trim().length >= 3;
  const reinspeccion = lote.state === "DISPUTED";

  const enviar = useAccion(
    async () => {
      await api.post(
        `/lots/${lote.id}/audit`,
        decision === "aprobar"
          ? { validatorId: u.id, approved: true, netWeightG: gramos, purity: pureza / 100 }
          : { validatorId: u.id, approved: false, reason: motivo.trim(), offendingDepositIds: marcados },
      );
      mutar("/lots");
      onListo();
    },
    { ok: decision === "aprobar" ? "Lote aprobado: el pago se está repartiendo" : "Lote rechazado" },
  );

  const resumen = useMemo(
    () =>
      decision === "aprobar"
        ? `Aprobar ${peso(gramos)} con pureza ${pureza} %`
        : `Rechazar${marcados.length ? ` · ${marcados.length} infractor${marcados.length === 1 ? "" : "es"}` : ""}`,
    [decision, gramos, pureza, marcados.length],
  );

  return (
    <Tarjeta titulo={reinspeccion ? "Reinspección" : "Auditar en la báscula"} className={s.panelAuditoria}>
      <Segmentos
        etiqueta="Decisión"
        valor={decision}
        onCambio={setDecision}
        opciones={[
          { valor: "aprobar", texto: "Aprobar" },
          { valor: "rechazar", texto: "Rechazar" },
        ]}
      />

      {decision === "aprobar" ? (
        <>
          <Campo
            etiqueta="Peso neto en báscula (kg)"
            ayuda={
              lote.estimated_weight_g && gramos > 0 ? (
                <span data-desvio={Math.abs(diferencia) > 0.15 || undefined} className={s.desvio}>
                  {diferencia >= 0 ? "+" : ""}
                  {Math.round(diferencia * 100)} % frente al estimado de la garita
                </span>
              ) : undefined
            }
          >
            <Entrada inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} className={s.entradaGrande} />
          </Campo>
          <label className={s.rango}>
            <span>Pureza</span>
            <input type="range" min={50} max={100} value={pureza} onChange={(e) => setPureza(Number(e.target.value))} />
            <b>{pureza} %</b>
          </label>
          <div className={s.fotoPronto}>
            <Camera size={16} />
            <span>Fotos de evidencia: se suben a Supabase Storage cuando el login esté activo.</span>
          </div>
        </>
      ) : (
        <>
          <Campo etiqueta="Motivo del rechazo">
            <textarea className={s.textarea} rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej. bolsas con líquido, vidrio mezclado…" />
          </Campo>
          <p className={s.nota}>
            <ShieldAlert size={15} />
            {marcados.length
              ? `${marcados.length} depósito(s) marcados pierden 10 puntos de confianza.`
              : "Si no marcas depósitos infractores, todos los recicladores del lote pierden 5 puntos de confianza."}
          </p>
        </>
      )}

      <Boton
        ancho
        variante={decision === "aprobar" ? "primario" : "peligro"}
        icono={decision === "aprobar" ? <Scale size={17} /> : <XCircle size={17} />}
        disabled={!valido}
        cargando={enviar.enviando}
        onClick={() => enviar.ejecutar()}
      >
        {resumen}
      </Boton>
    </Tarjeta>
  );
}

function PanelEstado({ lote }: { lote: Lote }) {
  const liquidar = useAccion(
    async () => {
      await api.post(`/lots/${lote.id}/settle`);
      mutar("/lots");
    },
    { ok: "Liquidación enviada" },
  );
  return (
    <Tarjeta titulo="Estado">
      <p className={s.nota}>{ESTADO_LOTE[lote.state]?.detalle}</p>
      {lote.audited_net_weight_g != null && (
        <div className={s.cifras2}>
          <span>
            Peso auditado <b>{peso(lote.audited_net_weight_g)}</b>
          </span>
          {lote.purity != null && (
            <span>
              Pureza <b>{Math.round(Number(lote.purity) * 100)} %</b>
            </span>
          )}
        </div>
      )}
      {lote.rejection_reason && <p className={s.motivo}>«{lote.rejection_reason}»</p>}
      {lote.state === "AUDITED_APPROVED" && (
        <Boton ancho variante="secundario" icono={<Coins size={17} />} cargando={liquidar.enviando} onClick={() => liquidar.ejecutar()}>
          Liquidar ahora
        </Boton>
      )}
      {lote.state === "BLOCK_LOCKED_AWAITING_PICKUP" || lote.state === "CAPTURED_PENDING_AUDIT" ? (
        <p className={s.tenue}>Aún no llega al Punto 2.</p>
      ) : null}
    </Tarjeta>
  );
}
