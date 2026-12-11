"use client";
// Piezas del reciclador que también reutiliza el driver: saldo, depósitos con estado del lote,
// línea de tiempo del lote y aviso de verificación.
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Check, Clock, PackageCheck, ShieldAlert, Truck, Wallet, XCircle } from "lucide-react";
import { api } from "@/lib/api";
import { useConsulta } from "@/lib/consulta";
import { ESTADO_LOTE, POLIMERO, cop, haceCuanto, peso } from "@/lib/formato";
import type { Billetera, Deposito, EstadoLote, EventoLote, Lote } from "@/lib/tipos";
import { BotonLink, Cifra, Esqueleto, Fila, Insignia } from "@/components/ui";
import s from "./piezas.module.css";

/* ------------------------------------------------------------------ saldo */
export function TarjetaSaldo({ billetera, base, compacta }: { billetera?: Billetera; base: string; compacta?: boolean }) {
  return (
    <section className={s.saldo}>
      <div className={s.saldoCabeza}>
        <span>
          <Wallet size={15} /> Puedes retirar
        </span>
        <Link href={`${base}/billetera`} aria-label="Ver billetera">
          <ArrowUpRight size={18} />
        </Link>
      </div>
      {billetera ? <Cifra className={s.saldoCifra}>{cop(billetera.retirableCop)}</Cifra> : <Esqueleto alto={46} ancho="60%" />}
      <div className={s.saldoPartes}>
        <div>
          <span>En validación</span>
          <strong>{billetera ? cop(billetera.enValidacionCop) : "—"}</strong>
        </div>
        <div>
          <span>Adelanto</span>
          <strong>{billetera ? cop(billetera.adelantoCop) : "—"}</strong>
        </div>
        <div>
          <span>Disponible</span>
          <strong>{billetera ? cop(billetera.disponibleCop) : "—"}</strong>
        </div>
      </div>
      {!compacta && (
        <div className={s.saldoAcciones}>
          <BotonLink href={`${base}/billetera/retirar`} variante="acento" ancho>
            Retirar
          </BotonLink>
          <BotonLink href={`${base}/billetera`} variante="fantasma" ancho className={s.saldoSecundario}>
            Movimientos
          </BotonLink>
        </div>
      )}
      {billetera && billetera.deudaCop > 0 && (
        <p className={s.deuda}>
          <ShieldAlert size={15} /> Debes {cop(billetera.deudaCop)} por adelantos de lotes rechazados. Se descuenta de tus próximos pagos.
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ estados de lotes */
/** Trae el estado de varios lotes en una sola consulta (para listas de depósitos). */
export function useLotes(ids: (string | null | undefined)[], cadaMs = 15000) {
  const unicos = [...new Set(ids.filter(Boolean) as string[])].sort();
  const clave = unicos.length ? `lotes:${unicos.join(",")}` : null;
  const { datos } = useConsulta<Record<string, Lote>>(clave, {
    cadaMs,
    buscar: async () => {
      const r = await Promise.allSettled(unicos.map((id) => api.get<Lote>(`/lots/${id}`)));
      return Object.fromEntries(r.flatMap((x, i) => (x.status === "fulfilled" ? [[unicos[i], x.value]] : [])));
    },
  });
  return datos ?? {};
}

export function InsigniaLote({ estado }: { estado?: EstadoLote }) {
  if (!estado) return <Insignia punto>En validación</Insignia>;
  const e = ESTADO_LOTE[estado];
  return (
    <Insignia tono={e.tono} punto>
      {e.etiqueta}
    </Insignia>
  );
}

export function FilaDeposito({ d, lote, base }: { d: Deposito; lote?: Lote; base: string }) {
  const pol = d.polymer ? POLIMERO[d.polymer] : null;
  if (!d.accepted)
    return (
      <Fila
        icono={<XCircle size={19} color="var(--peligro)" />}
        titulo="Envase rechazado"
        sub={`${d.rejection_reason ?? "No apto"} · ${haceCuanto(d.captured_at)}`}
        derecha={<Insignia tono="peligro">Rechazado</Insignia>}
      />
    );
  return (
    <Fila
      href={d.lot_id ? `${base}/lotes/${d.lot_id}` : undefined}
      icono={
        <span className={s.polimero} style={{ background: pol?.color }}>
          {pol?.nombre ?? "?"}
        </span>
      }
      titulo={`${peso(d.weight_g)} de ${pol?.nombre ?? "plástico"}`}
      sub={`${lote?.node_code ?? "Caneca"} · ${haceCuanto(d.captured_at)}`}
      derecha={
        <>
          <span>{cop(d.value_cop)}</span>
          <InsigniaLote estado={lote?.state} />
        </>
      }
    />
  );
}

/* ------------------------------------------------------------------ línea de tiempo del lote */
const PASOS = [
  { titulo: "Depositado", icono: Clock, campo: "opened_at" },
  { titulo: "Sellado con precinto", icono: PackageCheck, campo: "locked_at" },
  { titulo: "En camino con el driver", icono: Truck, campo: "collected_at" },
  { titulo: "Aprobado en Punto 2", icono: BadgeCheck, campo: "audited_at" },
  { titulo: "Pagado", icono: Wallet, campo: "settled_at" },
] as const;

export function LineaLote({ lote, eventos }: { lote: Lote; eventos?: EventoLote[] }) {
  const info = ESTADO_LOTE[lote.state];
  const fallo = info.paso < 0;
  // Paso alcanzado: si el lote está en disputa o rechazado, se marca hasta lo último que tenga fecha.
  const alcanzado = fallo ? PASOS.reduce((acc, p, i) => (lote[p.campo] ? i : acc), 0) : info.paso;
  return (
    <ol className={s.linea}>
      {PASOS.map((p, i) => {
        const hecho = i <= alcanzado;
        const actual = i === alcanzado && !fallo && lote.state !== "SETTLED";
        const Icono = p.icono;
        const fechaPaso = lote[p.campo] ?? (i === 0 ? lote.created_at : null);
        return (
          <li key={p.titulo} data-hecho={hecho || undefined} data-actual={actual || undefined}>
            <span className={s.lineaPunto}>{hecho && !actual ? <Check size={15} strokeWidth={3} /> : <Icono size={15} />}</span>
            <div>
              <strong>{p.titulo}</strong>
              <span>{hecho && fechaPaso ? haceCuanto(fechaPaso) : actual ? "Ahora" : "Pendiente"}</span>
            </div>
          </li>
        );
      })}
      {fallo && (
        <li data-fallo>
          <span className={s.lineaPunto}>
            <ShieldAlert size={15} />
          </span>
          <div>
            <strong>{info.etiqueta}</strong>
            <span>{lote.rejection_reason ?? info.detalle}</span>
          </div>
        </li>
      )}
      {eventos && eventos.length > 0 && <li className={s.lineaNota}>{eventos.length} cambios registrados en la bitácora del lote.</li>}
    </ol>
  );
}
