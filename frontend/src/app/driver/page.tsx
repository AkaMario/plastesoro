"use client";
// Inicio del driver: disponibilidad, ruta en curso, órdenes de la red abierta y ganancias.
import Link from "next/link";
import { ArrowRight, ChevronRight, Power, Route, ShieldCheck, Truck, Wallet } from "lucide-react";
import { api } from "@/lib/api";
import { useSesion, useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import { cop } from "@/lib/formato";
import type { Billetera, Orden } from "@/lib/tipos";
import { CajaError, Cifra, Esqueleto, Tarjeta, Vacio, useAccion } from "@/components/ui";
import { TarjetaOrden } from "@/components/driver/piezas";
import s from "@/components/driver/driver.module.css";

export default function Inicio() {
  const u = useUsuario();
  const { refrescar } = useSesion();
  const mias = useConsulta<Orden[]>(`/pickup-orders?driverId=${u.id}`, { cadaMs: 10000 });
  const abiertas = useConsulta<Orden[]>(`/pickup-orders?status=PENDING`, { cadaMs: 10000 });
  const billetera = useConsulta<Billetera>(`/users/${u.id}/wallet`, { cadaMs: 20000 });

  const enCurso = (mias.datos ?? []).find((o) => o.status === "ASSIGNED" || o.status === "IN_PROGRESS");
  const entregadas = (mias.datos ?? []).filter((o) => o.status === "DELIVERED");
  const libres = (abiertas.datos ?? []).filter((o) => !o.driver_user_id);
  const disponible = !!u.available;

  const cambiar = useAccion(
    async () => {
      await api.patch(`/users/${u.id}/availability`, { available: !disponible });
      await refrescar();
    },
    { ok: disponible ? "Quedaste fuera de turno" : "Estás en turno: te llegarán órdenes" },
  );

  return (
    <div className={s.pila}>
      <header className={s.saludo}>
        <span>{new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })}</span>
        <h1>Hola, {u.full_name.split(" ")[0]}</h1>
      </header>

      {!u.verified && (
        <Link href="/driver/verificacion" className={s.banner}>
          <ShieldCheck size={20} />
          <span>
            <strong>Verifica tu identidad</strong>
            Es necesario para cobrar tus fletes.
          </span>
          <ChevronRight size={18} />
        </Link>
      )}

      <button type="button" className={s.turno} data-on={disponible || undefined} onClick={() => cambiar.ejecutar()} disabled={cambiar.enviando || !!enCurso}>
        <span className={s.turnoIcono}>
          <Power size={22} />
        </span>
        <span className={s.turnoTexto}>
          <strong>{enCurso ? "En ruta" : disponible ? "En turno" : "Fuera de turno"}</strong>
          <small>{enCurso ? "Termina la entrega para recibir otra orden" : disponible ? "Recibes órdenes de recolección cercanas" : "Toca para empezar a recibir órdenes"}</small>
        </span>
        <span className={s.interruptor} aria-hidden>
          <i />
        </span>
      </button>

      <CajaError error={mias.error} reintentar={mias.recargar} />
      {mias.cargando ? (
        <Esqueleto alto={150} radio={22} />
      ) : enCurso ? (
        <Link href="/driver/ruta" className={s.enCurso}>
          <span className={s.etiqueta}>Ruta en curso</span>
          <strong>
            {enCurso.node_ids.length} {enCurso.node_ids.length === 1 ? "parada" : "paradas"} · #{enCurso.id.slice(0, 6)}
          </strong>
          <span className={s.enCursoCta}>
            <Route size={18} /> Continuar ruta <ArrowRight size={18} />
          </span>
          <Truck className={s.enCursoFondo} size={120} strokeWidth={1.2} />
        </Link>
      ) : null}

      <div className={s.dosCol}>
        <Link href="/driver/billetera" className={s.dato}>
          <Wallet size={18} />
          <small>Disponible</small>
          {billetera.datos ? <Cifra>{cop(billetera.datos.disponibleCop)}</Cifra> : <Esqueleto alto={26} ancho={90} />}
        </Link>
        <Link href="/driver/ordenes?vista=historial" className={s.dato}>
          <Truck size={18} />
          <small>Entregas</small>
          {mias.datos ? <Cifra>{entregadas.length}</Cifra> : <Esqueleto alto={26} ancho={40} />}
        </Link>
      </div>

      <Tarjeta
        titulo="Órdenes disponibles"
        accion={
          <Link href="/driver/ordenes" className={s.verTodo}>
            Ver todas
          </Link>
        }
      >
        <CajaError error={abiertas.error} reintentar={abiertas.recargar} />
        {abiertas.cargando && <Esqueleto alto={64} radio={16} />}
        {abiertas.datos && libres.length === 0 && (
          <Vacio icono={<Truck size={26} />} titulo="No hay órdenes en la red abierta" texto="Cuando una garita llene un bloque, aparece aquí." />
        )}
        <div className={s.listaOrdenes}>
          {libres.slice(0, 3).map((o) => (
            <TarjetaOrden key={o.id} o={o} />
          ))}
        </div>
      </Tarjeta>
    </div>
  );
}
