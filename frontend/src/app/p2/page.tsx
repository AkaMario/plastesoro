"use client";
// Bandeja del Punto 2: qué llegó, qué falta liquidar, disputas abiertas e integridad del ledger.
import Link from "next/link";
import { AlertTriangle, ArrowRight, BadgeCheck, Link2, Scale, Truck } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import { num, peso } from "@/lib/formato";
import type { Alerta, Lote, VerificacionLedger } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Tarjeta } from "@/components/ui";
import { TablaLotes } from "@/components/consola/piezas";
import s from "@/components/consola/consola.module.css";

export default function Bandeja() {
  const u = useUsuario();
  const transito = useConsulta<Lote[]>("/lots?state=IN_TRANSIT&limit=200", { cadaMs: 10000 });
  const aprobados = useConsulta<Lote[]>("/lots?state=AUDITED_APPROVED&limit=200", { cadaMs: 10000 });
  const disputas = useConsulta<Lote[]>("/lots?state=DISPUTED&limit=200", { cadaMs: 15000 });
  const pagados = useConsulta<Lote[]>("/lots?state=SETTLED&limit=200", { cadaMs: 30000 });
  const alertas = useConsulta<Alerta[]>("/alerts?open=true&limit=50", { cadaMs: 20000 });
  const ledger = useConsulta<VerificacionLedger>("/ledger/verify", { cadaMs: 60000 });

  const hoy = new Date().toDateString();
  const pagadosHoy = (pagados.datos ?? []).filter((l) => l.settled_at && new Date(l.settled_at).toDateString() === hoy);
  const kgHoy = pagadosHoy.reduce((a, l) => a + Number(l.audited_net_weight_g ?? 0), 0);
  const kgTransito = (transito.datos ?? []).reduce((a, l) => a + Number(l.estimated_weight_g ?? 0), 0);

  return (
    <div className={s.pila}>
      <Encabezado
        titulo={`Buen turno, ${u.full_name.split(" ")[0]}`}
        sub="Pesa y audita cada saco que llega. Al aprobar, el pago se reparte solo entre recicladores, driver y la empresa."
      />

      <div className={s.kpis}>
        <Kpi icono={<Truck size={18} />} titulo="Por auditar" valor={transito.datos?.length} sub={transito.datos ? `${peso(kgTransito)} estimados` : undefined} href="/p2/lotes?estado=IN_TRANSIT" tono="aviso" />
        <Kpi icono={<Scale size={18} />} titulo="Por liquidar" valor={aprobados.datos?.length} sub="Aprobados, pago en cola" href="/p2/lotes?estado=AUDITED_APPROVED" tono="info" />
        <Kpi icono={<AlertTriangle size={18} />} titulo="Disputas" valor={disputas.datos?.length} sub="Necesitan reinspección" href="/p2/lotes?estado=DISPUTED" tono="peligro" />
        <Kpi icono={<BadgeCheck size={18} />} titulo="Pagados hoy" valor={pagados.datos ? pagadosHoy.length : undefined} sub={pagados.datos ? `${peso(kgHoy)} auditados` : undefined} href="/p2/lotes?estado=SETTLED" tono="exito" />
      </div>

      <div className={s.columnas}>
        <Tarjeta
          titulo="Llegando al Punto 2"
          accion={
            <Link href="/p2/lotes?estado=IN_TRANSIT" className={s.verTodo}>
              Ver todos <ArrowRight size={14} />
            </Link>
          }
          relleno={false} className={s.tarjetaTabla}
        >
          <CajaError error={transito.error} reintentar={transito.recargar} />
          {transito.cargando ? (
            <div className={s.relleno}>
              <Esqueleto alto={180} radio={12} />
            </div>
          ) : (
            <TablaLotes compacta lotes={(transito.datos ?? []).slice(0, 8)} vacio="No hay sacos en camino. Cuando un driver recoja, aparecen aquí." />
          )}
        </Tarjeta>

        <div className={s.lado}>
          <Link href="/p2/ledger" className={s.ledger} data-ok={ledger.datos?.ok ?? undefined}>
            <span className={s.ledgerIcono}>
              <Link2 size={20} />
            </span>
            <span>
              <strong>{!ledger.datos ? "Verificando el ledger…" : ledger.datos.ok ? "Cadena íntegra" : "Cadena rota"}</strong>
              <small>
                {ledger.datos ? `${num(ledger.datos.transactions)} asientos encadenados` : ledger.error ? "No se pudo verificar" : "Recalculando hashes"}
              </small>
            </span>
          </Link>

          <Tarjeta
            titulo="Alertas abiertas"
            accion={
              <Link href="/p2/alertas" className={s.verTodo}>
                Ver <ArrowRight size={14} />
              </Link>
            }
          >
            {alertas.cargando && <Esqueleto alto={90} />}
            {alertas.datos?.length === 0 && <p className={s.tenue}>Sin alertas abiertas.</p>}
            <ul className={s.alertasMini}>
              {(alertas.datos ?? []).slice(0, 4).map((a) => (
                <li key={a.id} data-sev={a.severity}>
                  <i />
                  <span>{a.message}</span>
                </li>
              ))}
            </ul>
          </Tarjeta>
        </div>
      </div>
    </div>
  );
}

function Kpi({ icono, titulo, valor, sub, href, tono }: { icono: React.ReactNode; titulo: string; valor?: number; sub?: string; href: string; tono: string }) {
  return (
    <Link href={href} className={s.kpi} data-tono={tono}>
      <span className={s.kpiIcono}>{icono}</span>
      <small>{titulo}</small>
      {valor === undefined ? <Esqueleto alto={34} ancho={60} /> : <strong>{num(valor)}</strong>}
      {sub && <span className={s.kpiSub}>{sub}</span>}
    </Link>
  );
}
