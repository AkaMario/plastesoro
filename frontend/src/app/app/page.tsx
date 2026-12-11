"use client";
// Inicio del reciclador: saldo, racha, escanear, canecas cercanas y últimos depósitos.
import Link from "next/link";
import { ChevronRight, Flame, MapPin, Recycle, ScanLine, ShieldCheck } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import { clavePos, useUbicacion } from "@/lib/ubicacion";
import { distancia, num } from "@/lib/formato";
import type { Billetera, Deposito, NodoCercano, Racha } from "@/lib/tipos";
import { CajaError, Esqueleto, Fila, Insignia, Lista, Progreso, Tarjeta, Vacio } from "@/components/ui";
import { FilaDeposito, TarjetaSaldo, useLotes } from "@/components/reciclador/piezas";
import s from "./app.module.css";

export default function Inicio() {
  const u = useUsuario();
  const pos = useUbicacion();
  const billetera = useConsulta<Billetera>(`/users/${u.id}/wallet`, { cadaMs: 15000 });
  const racha = useConsulta<Racha>(`/users/${u.id}/streak`, { cadaMs: 60000 });
  const depositos = useConsulta<Deposito[]>(`/deposits?userId=${u.id}&limit=5`, { cadaMs: 15000 });
  const cerca = useConsulta<NodoCercano[]>(`/geo/nodes/nearby?${clavePos(pos)}&radiusM=6000&limit=3`, { cadaMs: 30000 });
  const lotes = useLotes((depositos.datos ?? []).map((d) => d.lot_id));
  const nombre = u.full_name.split(" ")[0];

  return (
    <div className={s.pila}>
      <header className={s.saludo}>
        <span>{new Date().toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })}</span>
        <h1>Hola, {nombre}</h1>
      </header>

      {!u.verified && (
        <Link href="/app/verificacion" className={s.banner}>
          <ShieldCheck size={20} />
          <span>
            <strong>Verifica tu identidad</strong>
            Es necesario para retirar tu dinero.
          </span>
          <ChevronRight size={18} />
        </Link>
      )}

      <CajaError error={billetera.error} reintentar={billetera.recargar} />
      <TarjetaSaldo billetera={billetera.datos} base="/app" />

      <div className={s.dosCol}>
        <Link href="/app/racha" className={s.miniRacha} data-activa={racha.datos?.activeToday || undefined}>
          <span className={s.llama}>
            <Flame size={22} />
          </span>
          {racha.datos ? (
            <>
              <strong>
                {racha.datos.displayedDays} {racha.datos.displayedDays === 1 ? "día" : "días"}
              </strong>
              <small>{racha.datos.activeToday ? "Ya reciclaste hoy" : racha.datos.atRisk ? "¡Recicla hoy para no perderla!" : "Recicla hoy y empieza"}</small>
              {racha.datos.nextMilestone && (
                <Progreso valor={racha.datos.displayedDays / racha.datos.nextMilestone.days} color="var(--oro)" />
              )}
            </>
          ) : (
            <Esqueleto alto={40} />
          )}
        </Link>
        <Link href="/app/escanear" className={s.ctaEscanear}>
          <ScanLine size={26} />
          <strong>Escanear caneca</strong>
          <small>Abre una sesión de 2 min y deposita</small>
        </Link>
      </div>

      <Tarjeta titulo="Canecas cerca de ti" accion={<Link href="/app/mapa">Ver mapa</Link>}>
        {cerca.cargando ? (
          <Esqueleto alto={120} />
        ) : cerca.datos?.length ? (
          <Lista>
            {cerca.datos.map((n) => (
              <Fila
                key={n.id}
                href="/app/mapa"
                icono={<MapPin size={19} />}
                titulo={n.name}
                sub={`${distancia(n.distance_m)} · ${n.zone_name ?? "Cartagena"}`}
                derecha={
                  <>
                    {Number(n.multiplier) > 1 && <Insignia tono="marca">×{num(n.multiplier)}</Insignia>}
                    <small className={s.tenue}>
                      {n.open_blocks}/{n.total_blocks} abiertos
                    </small>
                  </>
                }
              />
            ))}
          </Lista>
        ) : (
          <Vacio icono={<MapPin size={22} />} titulo="Sin canecas cerca" texto={pos.real ? "No hay canecas activas a menos de 6 km." : "Activa tu ubicación para ver las más cercanas."} />
        )}
      </Tarjeta>

      <Tarjeta titulo="Tus últimos depósitos" accion={<Link href="/app/depositos">Ver todos</Link>}>
        {depositos.cargando ? (
          <Esqueleto alto={160} />
        ) : depositos.datos?.length ? (
          <Lista>
            {depositos.datos.map((d) => (
              <FilaDeposito key={d.id} d={d} lote={d.lot_id ? lotes[d.lot_id] : undefined} base="/app" />
            ))}
          </Lista>
        ) : (
          <Vacio icono={<Recycle size={22} />} titulo="Aún no has depositado" texto="Escanea el QR de una caneca y deposita tus envases. Aquí verás cómo avanza cada lote hasta el pago." />
        )}
      </Tarjeta>
    </div>
  );
}
