"use client";
// Certificados Ley REP: kg liquidados por periodo, con código público y hash verificable.
import { useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink, FileBadge2, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { fecha, num } from "@/lib/formato";
import type { Certificado } from "@/lib/tipos";
import { Boton, CajaError, Encabezado, Esqueleto, Tarjeta, Vacio, useAccion, useAviso } from "@/components/ui";
import { useOrgId } from "@/components/b2b/piezas";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

function mesAnterior() {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
const nombreMes = (p: string) => new Date(`${p}-15`).toLocaleDateString("es-CO", { month: "long", year: "numeric" });

export default function Certificados() {
  const org = useOrgId();
  const certs = useConsulta<Certificado[]>("/compliance/certificates");
  const [periodo, setPeriodo] = useState(mesAnterior());
  const aviso = useAviso();
  const emitir = useAccion(
    async () => {
      await api.post("/compliance/certificates", { organizationId: org, period: periodo });
      mutar("/compliance/certificates");
    },
    { ok: "Certificado emitido" },
  );
  const lista = certs.datos ?? [];
  const total = lista.reduce((a, x) => a + Number(x.total_kg), 0);

  return (
    <div className={c.pila}>
      <Encabezado
        titulo="Certificados Ley REP"
        sub="Respaldan los kg de envases que tu empresa recuperó (Resolución 1407 de 2018 y Ley 2232 de 2022). Solo cuentan los lotes auditados y liquidados."
      />
      <div className={c.columnas}>
        <div className={c.pila}>
          <CajaError error={certs.error} reintentar={certs.recargar} />
          {certs.cargando && <Esqueleto alto={180} radio={20} />}
          {certs.datos && lista.length === 0 && (
            <Vacio icono={<FileBadge2 size={28} />} titulo="Aún no has emitido certificados" texto="Emite el primero cuando tengas kg liquidados en un mes." />
          )}
          <div className={s.certs}>
            {lista.map((x) => (
              <article key={x.id} className={s.cert}>
                <small>{nombreMes(x.period)}</small>
                <strong>{num(Number(x.total_kg))} kg</strong>
                <code>{x.verification_code}</code>
                <span className={c.tenue}>Emitido {fecha(x.issued_at, false)}</span>
                <div className={s.certAcciones}>
                  <Link href={`/verificar/${x.verification_code}`} target="_blank" className={c.verTodo}>
                    <ExternalLink size={14} /> Ver público
                  </Link>
                  <button
                    type="button"
                    className={c.verTodo}
                    onClick={() => {
                      void navigator.clipboard.writeText(`${window.location.origin}/verificar/${x.verification_code}`);
                      aviso("Enlace copiado");
                    }}
                  >
                    <Copy size={14} /> Copiar enlace
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
        <div className={c.pila}>
          <div className={s.total}>
            <small>Total certificado</small>
            <strong>{num(Math.round(total * 10) / 10)} kg</strong>
            <span>{num(lista.length)} certificados emitidos</span>
          </div>
          <Tarjeta titulo="Emitir certificado">
            <div className={s.form}>
              <label className={c.tenue} htmlFor="periodo">
                Periodo
              </label>
              <input id="periodo" type="month" className={s.periodo} value={periodo} max={mesAnterior()} onChange={(e) => setPeriodo(e.target.value)} />
              <Boton ancho icono={<Plus size={17} />} disabled={!periodo} cargando={emitir.enviando} onClick={() => emitir.ejecutar()}>
                Emitir {periodo ? nombreMes(periodo) : ""}
              </Boton>
              {emitir.error && <p className={c.tenue}>Si no hay kg liquidados en ese mes, no se puede emitir.</p>}
              <p className={c.tenue} style={{ margin: 0 }}>
                Un certificado por mes. El contenido queda sellado con un hash y la cabeza del ledger: cualquiera puede verificarlo con el código.
              </p>
            </div>
          </Tarjeta>
        </div>
      </div>
    </div>
  );
}
