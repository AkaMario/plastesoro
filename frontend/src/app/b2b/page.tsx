"use client";
// Resumen de la empresa: canecas, plástico recuperado del mes, alertas y cobro del mes.
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, BellRing, FileBadge2, MapPinned, Receipt, Recycle } from "lucide-react";
import { useSesion } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import { cop, num, peso } from "@/lib/formato";
import type { Alerta, Lote, ResumenFacturacion } from "@/lib/tipos";
import { CajaError, Encabezado, Esqueleto, Tarjeta } from "@/components/ui";
import { Bloques, InsigniaNodo, llenadoMax, puntoCaneca, useCanecas, useOrgId } from "@/components/b2b/piezas";
import c from "@/components/consola/consola.module.css";
import s from "@/components/b2b/b2b.module.css";

const Mapa = dynamic(() => import("@/components/mapa/Mapa"), { ssr: false, loading: () => <div className={s.mapa} /> });

const periodoActual = () => new Date().toISOString().slice(0, 7);

export default function Resumen() {
  const { usuario } = useSesion();
  const admin = usuario?.role !== "FLEET_OPERATOR";
  const org = useOrgId();
  const canecas = useCanecas();
  const lotes = useConsulta<Lote[]>("/lots?state=SETTLED&limit=500", { cadaMs: 60000 });
  const alertas = useConsulta<Alerta[]>("/alerts?open=true&limit=100", { cadaMs: 20000 });
  const cobro = useConsulta<ResumenFacturacion>(admin ? `/billing/organizations/${org}/summary?period=${periodoActual()}` : null, { cadaMs: 120000 });
  const [activa, setActiva] = useState<string | null>(null);

  const lista = canecas.datos ?? [];
  const activas = lista.filter((n) => n.status === "ACTIVE").length;
  const mes = periodoActual();
  const delMes = (lotes.datos ?? []).filter((l) => l.settled_at?.startsWith(mes));
  const gMes = delMes.reduce((a, l) => a + Number(l.audited_net_weight_g ?? 0), 0);
  const llenas = [...lista].sort((a, b) => llenadoMax(b) - llenadoMax(a)).slice(0, 5);
  const puntos = lista.map((n) => puntoCaneca(n, n.id === activa)).filter((p) => p !== null);

  return (
    <div className={c.pila}>
      <Encabezado titulo={usuario?.full_name ? `Hola, ${usuario.full_name.split(" ")[0]}` : "Resumen"} sub="Tus canecas, el plástico que recuperan y lo que respalda tu certificado Ley REP." />

      <div className={c.kpis}>
        <Kpi icono={<MapPinned size={18} />} titulo="Canecas activas" valor={canecas.datos ? `${activas}/${lista.length}` : undefined} sub="En la red de Cartagena" href="/b2b/canecas" tono="exito" />
        <Kpi icono={<Recycle size={18} />} titulo="Recuperado este mes" valor={lotes.datos ? peso(gMes) : undefined} sub={lotes.datos ? `${num(delMes.length)} lotes auditados` : undefined} href="/b2b/lotes?estado=SETTLED" tono="info" />
        <Kpi icono={<BellRing size={18} />} titulo="Alertas abiertas" valor={alertas.datos ? num(alertas.datos.length) : undefined} sub="Batería, disputas, mantenimiento" href="/b2b/alertas" tono="aviso" />
        {admin ? (
          <Kpi icono={<Receipt size={18} />} titulo="Cobro del mes" valor={cobro.datos ? cop(cobro.datos.totalCop) : undefined} sub="Instalación, mensualidad y por kg" href="/b2b/facturacion" tono="peligro" />
        ) : (
          <Kpi icono={<FileBadge2 size={18} />} titulo="Lotes del mes" valor={lotes.datos ? num(delMes.length) : undefined} sub="Liquidados" href="/b2b/lotes" tono="peligro" />
        )}
      </div>

      <CajaError error={canecas.error} reintentar={canecas.recargar} />
      <div className={s.mapaSplit}>
        <div className={s.mapa}>
          <Mapa puntos={puntos} onPunto={setActiva} encuadrar />
        </div>
        <Tarjeta
          titulo="Las más llenas"
          accion={
            <Link href="/b2b/canecas" className={c.verTodo}>
              Todas <ArrowRight size={14} />
            </Link>
          }
        >
          {canecas.cargando && <Esqueleto alto={300} />}
          <div className={s.listaCanecas}>
            {llenas.map((n) => (
              <Link key={n.id} href={`/b2b/canecas/${n.id}`} className={s.caneca} data-activa={n.id === activa || undefined}>
                <Bloques n={n} />
                <span className={s.canecaTexto}>
                  <strong>{n.name}</strong>
                  <small>
                    {n.code} · {Math.round(llenadoMax(n) * 100)} % el bloque más lleno
                  </small>
                </span>
                <InsigniaNodo estado={n.status} />
              </Link>
            ))}
          </div>
        </Tarjeta>
      </div>
    </div>
  );
}

function Kpi({ icono, titulo, valor, sub, href, tono }: { icono: React.ReactNode; titulo: string; valor?: string; sub?: string; href: string; tono: string }) {
  return (
    <Link href={href} className={c.kpi} data-tono={tono}>
      <span className={c.kpiIcono}>{icono}</span>
      <small>{titulo}</small>
      {valor === undefined ? <Esqueleto alto={34} ancho={80} /> : <strong>{valor}</strong>}
      {sub && <span className={c.kpiSub}>{sub}</span>}
    </Link>
  );
}
