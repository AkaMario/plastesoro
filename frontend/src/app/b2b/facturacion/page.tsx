"use client";
// Facturación: lo que la empresa paga a Plastesoro por periodo (instalación, mensualidad por caneca
// y precio por kg recuperado).
import { useState } from "react";
import { CalendarClock, Package, Scale } from "lucide-react";
import { useConsulta } from "@/lib/consulta";
import { cop, fecha, num } from "@/lib/formato";
import type { Cobro, Organizacion, ResumenFacturacion } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Tarjeta } from "@/components/ui";
import { useCanecas, useOrgId } from "@/components/b2b/piezas";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

const TIPO: Record<Cobro["kind"], { texto: string; icono: typeof Package }> = {
  SETUP: { texto: "Instalación", icono: Package },
  MONTHLY: { texto: "Mensualidad", icono: CalendarClock },
  PER_KG: { texto: "Por kg recuperado", icono: Scale },
};

/** Últimos 12 meses, del más reciente al más viejo. */
function periodos() {
  const hoy = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
}
const nombreMes = (p: string) => new Date(`${p}-15`).toLocaleDateString("es-CO", { month: "long", year: "numeric" });

export default function Facturacion() {
  const org = useOrgId();
  const [periodo, setPeriodo] = useState(periodos()[0]);
  const resumen = useConsulta<ResumenFacturacion>(`/billing/organizations/${org}/summary?period=${periodo}`);
  const datosOrg = useConsulta<Organizacion>(`/organizations/${org}`);
  const canecas = useCanecas(120000);
  const codigos = new Map((canecas.datos ?? []).map((n) => [n.id, n.code]));
  const r = resumen.datos;

  return (
    <div className={c.pila}>
      <Encabezado
        titulo="Facturación"
        sub={datosOrg.datos ? `Precio pactado: ${cop(datosOrg.datos.price_per_kg_cop)} por kg recuperado.` : "Lo que pagas por la red de canecas."}
        accion={
          <select className={s.periodo} value={periodo} onChange={(e) => setPeriodo(e.target.value)} aria-label="Periodo">
            {periodos().map((p) => (
              <option key={p} value={p}>
                {nombreMes(p)}
              </option>
            ))}
          </select>
        }
      />
      <CajaError error={resumen.error} reintentar={resumen.recargar} />
      <div className={c.columnas}>
        <div className={c.pila}>
          {resumen.cargando ? (
            <Esqueleto alto={130} radio={20} />
          ) : (
            <div className={s.total}>
              <small>Total de {nombreMes(periodo)}</small>
              <strong>{cop(r?.totalCop ?? 0)}</strong>
              <span>
                {r?.organization.name}
                {r?.organization.nit && ` · NIT ${r.organization.nit}`}
              </span>
            </div>
          )}
          <Tarjeta titulo="Cobros del periodo" relleno={false} className={c.tarjetaTabla}>
            <div className={c.tablaCaja}>
              <table className={c.tabla}>
                <thead>
                  <tr>
                    <th>Concepto</th>
                    <th>Caneca</th>
                    <th className={c.num}>Kg</th>
                    <th className={c.num}>Valor</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {(r?.charges ?? []).map((x) => (
                    <tr key={x.id}>
                      <td>{TIPO[x.kind]?.texto ?? x.kind}</td>
                      <td className={c.mono}>{x.node_id ? (codigos.get(x.node_id) ?? "—") : "—"}</td>
                      <td className={c.num}>{x.quantity_kg != null ? num(Number(x.quantity_kg)) : "—"}</td>
                      <td className={c.num}>{cop(x.amount_cop)}</td>
                      <td className={c.tenue}>{fecha(x.created_at, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {r && r.charges.length === 0 && <p className={c.tablaVacia}>No hay cobros en este periodo.</p>}
            </div>
          </Tarjeta>
        </div>
        <Tarjeta titulo="Por concepto">
          <div className={c.pila} style={{ gap: 10 }}>
            {(["SETUP", "MONTHLY", "PER_KG"] as const).map((k) => {
              const fila = r?.byKind.find((b) => b.kind === k);
              const T = TIPO[k];
              return (
                <div key={k} className={s.caneca}>
                  <T.icono size={20} />
                  <span className={s.canecaTexto}>
                    <strong>{T.texto}</strong>
                    <small>
                      {num(fila?.charges ?? 0)} cobros{k === "PER_KG" && fila ? ` · ${num(fila.quantity_kg)} kg` : ""}
                    </small>
                  </span>
                  <strong className={c.mono}>{cop(fila?.amount_cop ?? 0)}</strong>
                </div>
              );
            })}
            <p className={c.tenue} style={{ margin: "6px 0 0" }}>
              La instalación se cobra al activar cada caneca; la mensualidad y los kg, al cierre de mes.
            </p>
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}
