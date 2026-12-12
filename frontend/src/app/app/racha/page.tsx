"use client";
// Racha híbrida: días seguidos, congeladores, calendario de actividad, insignias y ranking.
import { Flame, Gem, Lock, Shell, Snowflake, Sprout, Trees, Trophy, Turtle, Waves, type LucideIcon } from "lucide-react";
import { useUsuario } from "@/lib/sesion";
import { useConsulta } from "@/lib/consulta";
import { fecha, num } from "@/lib/formato";
import type { DiaCalendario, FilaRanking, Hito, Racha as TRacha } from "@/lib/tipos";
import { Avatar, CajaError, Esqueleto, Tarjeta } from "@/components/ui";
import s from "./racha.module.css";

const INSIGNIA: Record<string, LucideIcon> = { semilla: Sprout, ola: Waves, caracol: Shell, tortuga: Turtle, manglar: Trees, tesoro: Gem };

export default function Racha() {
  const u = useUsuario();
  const racha = useConsulta<TRacha>(`/users/${u.id}/streak`, { cadaMs: 30000 });
  const cal = useConsulta<DiaCalendario[]>(`/users/${u.id}/streak/calendar?days=35`, { cadaMs: 60000 });
  const hitos = useConsulta<Hito[]>("/streaks/milestones");
  const ranking = useConsulta<FilaRanking[]>("/streaks/leaderboard?limit=10", { cadaMs: 60000 });
  const r = racha.datos;
  const logrados = new Set(r?.achievements.map((a) => a.days));
  const maxKg = Math.max(0.001, ...(cal.datos ?? []).map((d) => d.kg));

  return (
    <div className={s.pila}>
      <CajaError error={racha.error} reintentar={racha.recargar} />
      <section className={s.hero} data-activa={r?.activeToday || undefined} data-riesgo={r?.atRisk || undefined}>
        <div className={s.llama}>
          <Flame size={44} strokeWidth={1.8} />
        </div>
        {r ? (
          <>
            <strong className={s.dias}>{r.displayedDays}</strong>
            <span className={s.diasTexto}>{r.displayedDays === 1 ? "día seguido" : "días seguidos"}</span>
            <p>
              {r.activeToday
                ? "Hoy ya cuenta. ¡Vuelve mañana!"
                : r.atRisk
                  ? "Tu racha está en riesgo: recicla hoy para mantenerla."
                  : "Deposita hoy para empezar una racha nueva."}
            </p>
            <div className={s.datos}>
              <span>
                <Snowflake size={15} /> {r.freezesAvailable} congeladores
              </span>
              <span>
                <Trophy size={15} /> Récord {r.longestDays} días
              </span>
            </div>
            {r.nextMilestone && (
              <div className={s.siguiente}>
                <div>
                  <span>Próxima insignia</span>
                  <strong>{r.nextMilestone.name}</strong>
                </div>
                <small>
                  {r.daysToNextMilestone} {r.daysToNextMilestone === 1 ? "día" : "días"}
                </small>
                <div className={s.barra}>
                  <i style={{ width: `${(r.displayedDays / r.nextMilestone.days) * 100}%` }} />
                </div>
              </div>
            )}
          </>
        ) : (
          <Esqueleto alto={120} ancho={200} />
        )}
      </section>

      <Tarjeta titulo="Últimas 5 semanas" accion={<span className={s.leyenda}>Más kg, más verde</span>}>
        {cal.datos ? (
          <div className={s.calendario}>
            {["L", "M", "M", "J", "V", "S", "D"].map((d, i) => (
              <span key={i} className={s.diaSemana}>
                {d}
              </span>
            ))}
            {Array.from({ length: (new Date(cal.datos[0].day + "T12:00").getDay() + 6) % 7 }).map((_, i) => (
              <span key={`v${i}`} />
            ))}
            {cal.datos.map((d) => (
              <span
                key={d.day}
                className={s.celda}
                style={{ "--n": d.deposits ? 0.25 + 0.75 * (d.kg / maxKg) : 0 } as React.CSSProperties}
                title={`${fecha(d.day + "T12:00", false)}: ${d.deposits} depósitos, ${num(d.kg)} kg`}
                data-hoy={d.day === cal.datos!.at(-1)!.day || undefined}
                data-vacio={!d.deposits || undefined}
              >
                {Number(d.day.slice(8))}
              </span>
            ))}
          </div>
        ) : (
          <Esqueleto alto={220} />
        )}
      </Tarjeta>

      <Tarjeta titulo="Insignias">
        <div className={s.insignias}>
          {(hitos.datos ?? []).map((h) => {
            const Icono = INSIGNIA[h.badge] ?? Trophy;
            const ok = logrados.has(h.days);
            return (
              <div key={h.days} className={s.insignia} data-ok={ok || undefined}>
                <span>{ok ? <Icono size={26} /> : <Lock size={20} />}</span>
                <strong>{h.name}</strong>
                <small>{h.days} días</small>
              </div>
            );
          })}
          {hitos.cargando && <Esqueleto alto={120} />}
        </div>
      </Tarjeta>

      <Tarjeta titulo="Ranking de Cartagena">
        {ranking.datos ? (
          <ol className={s.ranking}>
            {ranking.datos.map((f, i) => (
              <li key={f.user_id} data-yo={f.user_id === u.id || undefined}>
                <b>{i + 1}</b>
                <Avatar nombre={f.full_name} tamano={34} />
                <div className={s.rankingTexto}>
                  <strong>{f.user_id === u.id ? `${f.full_name} (tú)` : f.full_name}</strong>
                  <small>{f.active_today ? "Recicló hoy" : `Récord ${f.longest_days} días`}</small>
                </div>
                <em>
                  <Flame size={15} /> {f.current_days}
                </em>
              </li>
            ))}
          </ol>
        ) : (
          <Esqueleto alto={200} />
        )}
      </Tarjeta>
    </div>
  );
}
