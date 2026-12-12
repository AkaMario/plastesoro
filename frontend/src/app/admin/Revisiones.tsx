"use client";

import { useEffect, useState } from "react";
import { Boton, Campo, Encabezado, Insignia, Selector, Tarjeta, useAccion } from "@/components/ui";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { cop, fecha, RETIRO_ESTADO } from "@/lib/formato";
import type { Retiro, Verificacion } from "@/lib/tipos";
import { Lectura, Tabla, type Salud } from "./piezas";
import s from "./admin.module.css";

const PENDIENTES = "/verifications?status=PENDING";
type Solicitud = Verificacion & { storage_path: string | null };
type RetiroOperacion = Retiro & { provider: string; provider_reference: string | null };

export function Kyc() {
  const cola = useConsulta<Solicitud[]>(PENDIENTES, { cadaMs: 15000 });
  return (
    <div className={s.pila}>
      <Encabezado titulo="Verificación de identidad" />
      <Tarjeta titulo="Solicitudes pendientes">
        <Lectura consulta={cola}>{(datos) => datos.length ? (
          <ul className={s.filas}>{datos.map((v) => <li key={v.id}><Revision solicitud={v} /></li>)}</ul>
        ) : <p>La cola de revisión está al día.</p>}</Lectura>
      </Tarjeta>
    </div>
  );
}

function Revision({ solicitud }: { solicitud: Solicitud }) {
  const [motivo, setMotivo] = useState("");
  const [documento, setDocumento] = useState<{ url: string; hasta: number } | null>(null);
  const ruta = `/verifications/${solicitud.id}`;
  useEffect(() => {
    if (!documento) return;
    const timer = window.setTimeout(() => setDocumento(null), Math.max(0, documento.hasta - Date.now()));
    return () => window.clearTimeout(timer);
  }, [documento]);
  const firmar = useAccion(async () => {
    const inicio = Date.now();
    const d = await api.get<{ url: string; expiresInSeconds: number }>(`${ruta}/document-url`);
    setDocumento({ url: d.url, hasta: inicio + d.expiresInSeconds * 1000 });
  });
  const revisar = useAccion(async (approved: boolean) => {
    await api.post(`${ruta}/review`, { approved, reason: approved ? undefined : motivo.trim() });
    mutar(PENDIENTES);
    mutar("/admin/actions");
  }, { ok: "Revisión registrada" });

  return (
    <div className={s.pila}>
      <div>
        <strong>{solicitud.full_name}</strong>
        <p>{solicitud.document_type} ••••{solicitud.document_last4} · {fecha(solicitud.created_at)}</p>
        {solicitud.storage_path ? (
          <div className={s.acciones}>
            <Boton variante="secundario" cargando={firmar.enviando} onClick={() => firmar.ejecutar()}>
              {documento ? "Renovar enlace" : "Generar enlace firmado"}
            </Boton>
            {documento && <a href={documento.url} target="_blank" rel="noopener noreferrer" onClick={(e) => {
              if (Date.now() >= documento.hasta) {
                e.preventDefault();
                setDocumento(null);
              }
            }}>Abrir documento</a>}
          </div>
        ) : <p>La solicitud no tiene un documento adjunto.</p>}
      </div>
      <Campo etiqueta="Motivo si rechazas la solicitud">
        <textarea className={s.textarea} rows={2} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
      </Campo>
      <div className={s.acciones}>
        <Boton cargando={revisar.enviando} onClick={() => revisar.ejecutar(true)}>Aprobar identidad</Boton>
        <Boton variante="peligro" disabled={motivo.trim().length < 3 || revisar.enviando} onClick={() => revisar.ejecutar(false)}>Rechazar solicitud</Boton>
      </div>
    </div>
  );
}

export function Retiros() {
  const retiros = useConsulta<RetiroOperacion[]>("/payouts", { cadaMs: 12000 });
  const salud = useConsulta<Salud>("/health", { cadaMs: 15000 });
  const pruebas = salud.datos?.payouts.live === false && !salud.error;
  return (
    <div className={s.pila}>
      <Encabezado titulo="Retiros" />
      <Tarjeta titulo="Solicitudes recientes">
        <Lectura consulta={retiros}>{(datos) => datos.length ? (
          <Tabla columnas={["Solicitud", "Destino", "Monto", "Estado", "Gestión"]}>
            {datos.map((r) => (
              <tr key={r.id}>
                <td title={r.id}>#{r.id.slice(0, 8)}<br />{fecha(r.created_at)}</td>
                <td>{r.method_type} {r.destination_masked}<br />{r.provider}</td>
                <td>{cop(r.amount_cop)}</td>
                <td><Insignia tono={RETIRO_ESTADO[r.status].tono}>{RETIRO_ESTADO[r.status].etiqueta}</Insignia>
                  {r.failure_reason && <p>{r.failure_reason}</p>}</td>
                <td><AccionesRetiro retiro={r} pruebas={pruebas} /></td>
              </tr>
            ))}
          </Tabla>
        ) : <p>No hay retiros registrados.</p>}</Lectura>
      </Tarjeta>
    </div>
  );
}

function AccionesRetiro({ retiro, pruebas }: { retiro: RetiroOperacion; pruebas: boolean }) {
  const [resultado, setResultado] = useState<"PAID" | "FAILED">("PAID");
  const accion = useAccion(async (operacion: "retry" | "sandbox/complete") => {
    const respuesta = await api.post<{ applied?: number }>(`/payouts/${retiro.id}/${operacion}`,
      operacion === "retry" ? {} : { outcome: resultado });
    mutar("/payouts");
    mutar("/admin/actions");
    if (respuesta.applied === 0) throw new Error("El retiro ya cambió de estado. Revisa el estado actualizado.");
  }, { ok: "Solicitud actualizada" });
  const reintentar = retiro.status === "REQUESTED" || (retiro.status === "PROCESSING" && !retiro.provider_reference);
  const completar = retiro.provider === "SANDBOX" && retiro.status === "PROCESSING" && !!retiro.provider_reference;

  if (!pruebas || (!reintentar && !completar)) return "—";
  return (
    <div className={s.acciones}>
      {reintentar && <Boton variante="secundario" cargando={accion.enviando} onClick={() => accion.ejecutar("retry")}>Reintentar envío</Boton>}
      {completar && <>
        <Selector aria-label="Resultado en sandbox" value={resultado} disabled={accion.enviando}
          onChange={(e) => setResultado(e.target.value === "FAILED" ? "FAILED" : "PAID")}>
          <option value="PAID">Pagado</option>
          <option value="FAILED">Fallido</option>
        </Selector>
        <Boton cargando={accion.enviando} onClick={() => accion.ejecutar("sandbox/complete")}>Completar en sandbox</Boton>
      </>}
    </div>
  );
}
