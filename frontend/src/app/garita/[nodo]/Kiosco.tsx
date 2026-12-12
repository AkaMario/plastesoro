"use client";
// Pantalla de la garita (kiosco de 1,60 m). Quien recicla no necesita celular ni cuenta: la pantalla
// suma lo que lleva, al terminar elige EFECTIVO o BONO (+20 %) y la garita imprime el recibo, que se
// cobra en un punto de canje. Si se va sin elegir, a los 90 s se imprime como efectivo.
// El panel «Simulador» hace de hardware para la demo (compuerta, sensores, puerta trasera).
// Todas las llamadas van por /api/garita: el servidor de Next las firma con HMAC como la caneca real;
// la llave nunca llega al navegador.
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Banknote, BatteryMedium, CheckCircle2, DoorOpen, Gift, Lock, PackageCheck, Printer, SlidersHorizontal, Wrench, X, XCircle } from "lucide-react";
import { apiGarita, mensajeDe, nuevaClave } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { POLIMERO, cop, haceCuanto, infoPolimero, num, peso } from "@/lib/formato";
import type { EleccionRecibo, EventoNodo, Nodo, Polimero, Recibo, ReciboActual, ResultadoDeposito } from "@/lib/tipos";
import Logo from "@/components/marca/Logo";
import Tiquete from "@/components/recibo/Tiquete";
import s from "./garita.module.css";

/** Segundos sin depositar tras los que la garita imprime sola (igual que RECEIPT_IDLE_SECONDS). */
const INACTIVIDAD_S = 90;
/** Claves de caché propias de la garita (van por el proxy firmado, no por la API directa). */
const claveNodo = (id: string) => `garita:/nodes/${id}`;
const claveRecibo = (id: string) => `garita:/nodes/${id}/receipt`;

type Destello = { tipo: "ok" | "no" | "info"; titulo: string; detalle?: string; id: number };

const EVENTO: Record<EventoNodo["type"], string> = {
  REAR_DOOR_OPENED: "Puerta trasera abierta",
  REAR_DOOR_DENIED: "Puerta trasera denegada",
  GATE_REJECTED: "Compuerta rechazó un objeto",
  BLOCK_SEALED: "Bloque sellado con precinto",
  BLOCK_EMPTIED: "Bloque vaciado",
  STATUS_CHANGED: "Cambio de estado",
  LOW_BATTERY: "Batería baja",
  MAINTENANCE_OPENED: "Mantenimiento abierto",
  MAINTENANCE_CLOSED: "Mantenimiento cerrado",
};

export default function Kiosco() {
  const { nodo: id } = useParams<{ nodo: string }>();
  const nodo = useConsulta<Nodo>(claveNodo(id), { cadaMs: 3000, buscar: () => apiGarita.get<Nodo>(`/nodes/${id}`) });
  const eventos = useConsulta<EventoNodo[]>(`garita:/nodes/${id}/events`, {
    cadaMs: 4000,
    buscar: () => apiGarita.get<EventoNodo[]>(`/nodes/${id}/events`, { limit: 6 }),
  });
  const [destello, setDestello] = useState<Destello | null>(null);
  const [panel, setPanel] = useState(true);

  const mostrar = useCallback((d: Omit<Destello, "id">) => {
    const nuevo = { ...d, id: Date.now() };
    setDestello(nuevo);
    window.setTimeout(() => setDestello((x) => (x?.id === nuevo.id ? null : x)), 3200);
  }, []);

  const n = nodo.datos;
  const multiplicador = Number(n?.zone_multiplier ?? 1);

  return (
    <div className={s.kiosco} data-panel={panel || undefined}>
      <main className={s.pantalla}>
        <header className={s.cabeza}>
          <Logo tamano={28} />
          <div className={s.nodo}>
            <strong>{n?.code ?? "…"}</strong>
            <span>{n?.name}</span>
          </div>
        </header>

        {n && n.status !== "ACTIVE" ? (
          <section className={s.fuera}>
            <Wrench size={56} />
            <h1>{n.status === "MAINTENANCE" ? "En mantenimiento" : "Garita inactiva"}</h1>
            <p>Esta caneca no está recibiendo plástico por ahora. Busca otra en el mapa de la app.</p>
          </section>
        ) : (
          <PanelRecibo nodoId={id} multiplicador={multiplicador} />
        )}

        <section className={s.bloques}>
          {(n?.blocks ?? []).map((b) => {
            const f = Number(b.fill_ratio);
            return (
              <div key={b.id} className={s.bloque} data-lleno={b.locked || undefined}>
                <span className={s.tubo}>
                  <i style={{ height: `${Math.min(100, f * 100)}%`, background: infoPolimero(b.polymer).color }} />
                  <b style={{ bottom: "80%" }} />
                </span>
                <strong>{infoPolimero(b.polymer).nombre}</strong>
                <small>{b.locked ? <><Lock size={12} /> Sellado</> : `${Math.round(f * 100)} %`}</small>
              </div>
            );
          })}
        </section>

        {destello && (
          <div className={s.destello} data-tipo={destello.tipo} key={destello.id}>
            {destello.tipo === "ok" ? <CheckCircle2 size={88} /> : destello.tipo === "no" ? <XCircle size={88} /> : <DoorOpen size={88} />}
            <h2>{destello.titulo}</h2>
            {destello.detalle && <p>{destello.detalle}</p>}
          </div>
        )}
      </main>

      <aside className={s.panel}>
        <header className={s.panelCabeza}>
          <Link href="/garita" className={s.volver}>
            <ArrowLeft size={16} /> Garitas
          </Link>
          <button type="button" onClick={() => setPanel(false)} aria-label="Ocultar simulador">
            <X size={18} />
          </button>
        </header>
        <h2>
          <SlidersHorizontal size={18} /> Simulador de hardware
        </h2>
        <p className={s.nota}>Hace de cámara, compuerta, sensores y cerradura para la demo.</p>
        {n && <Simulador nodo={n} mostrar={mostrar} />}

        <h3>Bitácora de la garita</h3>
        <ul className={s.eventos}>
          {(eventos.datos ?? []).map((e) => (
            <li key={e.id}>
              <span>{EVENTO[e.type] ?? e.type}</span>
              <small>{haceCuanto(e.created_at)}</small>
            </li>
          ))}
          {eventos.datos?.length === 0 && <li className={s.vacio}>Sin eventos todavía.</li>}
        </ul>
      </aside>

      {!panel && (
        <button type="button" className={s.abrirPanel} onClick={() => setPanel(true)}>
          <SlidersHorizontal size={18} /> Simulador
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ recibo */
function PanelRecibo({ nodoId, multiplicador }: { nodoId: string; multiplicador: number }) {
  const actual = useConsulta<ReciboActual>(claveRecibo(nodoId), {
    cadaMs: 1500,
    buscar: () => apiGarita.get<ReciboActual>(`/nodes/${nodoId}/receipt`),
  });
  const [impreso, setImpreso] = useState<Recibo | null>(null);
  const [imprimiendo, setImprimiendo] = useState<EleccionRecibo | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const auto = useRef<string | null>(null);

  const r = actual.datos;
  const abierto = !!r?.open && r.depositsCount > 0;

  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const imprimir = useCallback(
    async (eleccion: EleccionRecibo) => {
      setImprimiendo(eleccion);
      setError(null);
      try {
        const rec = await apiGarita.post<Recibo>(`/nodes/${nodoId}/receipt/close`, { choice: eleccion });
        setImpreso(rec);
        mutar(claveRecibo(nodoId));
      } catch (e) {
        setError(e);
      } finally {
        setImprimiendo(null);
      }
    },
    [nodoId],
  );

  // Se fue sin elegir: a los 90 s sin depositar se imprime como efectivo (una sola vez por recibo).
  const ultimo = r?.lastDepositAt ? new Date(r.lastDepositAt).getTime() : 0;
  const quedan = abierto && ultimo ? Math.max(0, Math.ceil((ultimo + INACTIVIDAD_S * 1000 - ahora) / 1000)) : INACTIVIDAD_S;
  useEffect(() => {
    if (abierto && r?.code && quedan === 0 && !imprimiendo && auto.current !== r.code) {
      auto.current = r.code;
      void imprimir("CASH");
    }
  }, [abierto, r?.code, quedan, imprimiendo, imprimir]);

  // El recibo impreso queda en pantalla 20 s (o hasta que alguien deposite otra vez).
  useEffect(() => {
    if (!impreso) return;
    const t = window.setTimeout(() => setImpreso(null), 20000);
    return () => window.clearTimeout(t);
  }, [impreso]);
  // Si alguien empieza a depositar, la pantalla vuelve a «Llevas» aunque el recibo anterior siga en estado.
  if (impreso && !abierto) {
    return (
      <section className={s.centro} data-modo="impreso">
        <div className={s.salida}>
          <span className={s.ranura} />
          <div className={s.papel}>
            <Tiquete recibo={impreso} id="tiquete-garita" />
          </div>
        </div>
        <div className={s.instrucciones}>
          <h1>
            ¡Listo! Toma
            <br />
            tu <em>recibo</em>.
          </h1>
          <ol>
            <li>Llévalo a un punto de canje antes de 20 días.</li>
            <li>{impreso.choice === "VOUCHER" ? "Te dan un bono para restaurantes y tiendas aliadas." : "Te pagan en efectivo ahí mismo."}</li>
            <li>No lo pierdas: el código es lo que vale.</li>
          </ol>
          <button type="button" className={s.reimprimir} onClick={() => window.print()}>
            <Printer size={18} /> Imprimir de nuevo
          </button>
        </div>
      </section>
    );
  }

  if (!abierto) {
    return (
      <section className={s.centro}>
        <div className={s.esperando}>
          <span className={s.boca}>
            <i />
          </span>
          <small>Mete un envase por la compuerta</small>
        </div>
        <div className={s.instrucciones}>
          <h1>
            Deposita, elige
            <br />y <em>cobra</em>.
          </h1>
          <ol>
            <li>Mete los envases de uno en uno: botellas, tapas y frascos.</li>
            <li>La pantalla suma lo que llevas.</li>
            <li>Elige efectivo o bono y toma tu recibo impreso.</li>
          </ol>
          {multiplicador > 1 && <span className={s.bono}>Esta zona paga ×{num(multiplicador)}</span>}
        </div>
      </section>
    );
  }

  return (
    <section className={s.llevas}>
      <div className={s.cuenta}>
        <small>Llevas</small>
        <strong key={r.valueCop}>{cop(r.valueCop)}</strong>
        <span>
          {r.depositsCount} {r.depositsCount === 1 ? "envase" : "envases"} · {peso(r.weightG)}
        </span>
      </div>
      <p className={s.pregunta}>¿Cómo lo quieres?</p>
      <div className={s.opciones}>
        <button type="button" className={s.opcion} onClick={() => imprimir("CASH")} disabled={!!imprimiendo}>
          <Banknote size={44} />
          <b>Dinero</b>
          <strong>{cop(r.valueCop)}</strong>
          <small>En efectivo en el punto de canje</small>
          {imprimiendo === "CASH" && <em>Imprimiendo…</em>}
        </button>
        <button type="button" className={s.opcion} data-bono onClick={() => imprimir("VOUCHER")} disabled={!!imprimiendo}>
          <span className={s.extra}>+{r.voucherBonusPct ?? 20} %</span>
          <Gift size={44} />
          <b>Bono</b>
          <strong>{cop(r.voucherValueCop)}</strong>
          <small>Para restaurantes y tiendas aliadas</small>
          {imprimiendo === "VOUCHER" && <em>Imprimiendo…</em>}
        </button>
      </div>
      <p className={s.sigue}>
        ¿Tienes más envases? Sigue depositando. Si no eliges, en {quedan} s se imprime en efectivo.
      </p>
      {!!error && <p className={s.errorRecibo}>{mensajeDe(error)}</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ simulador */
const RECHAZOS = ["Metal: lata de aluminio", "Vidrio", "Envase con líquido", "Icopor no es aceptado", "Objeto no reconocido"];

function Simulador({ nodo, mostrar }: { nodo: Nodo; mostrar: (d: Omit<Destello, "id">) => void }) {
  const polimeros = [...new Set((nodo.blocks ?? []).map((b) => b.polymer).filter((p): p is Polimero => p != null))];
  const [polimero, setPolimero] = useState<Polimero>(polimeros[0] ?? "PET");
  const [gramos, setGramos] = useState(32);
  const [rechazo, setRechazo] = useState(RECHAZOS[0]);
  const [bateria, setBateria] = useState(86);
  const [token, setToken] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  async function hacer(clave: string, fn: () => Promise<void>) {
    setOcupado(clave);
    try {
      await fn();
    } catch (e) {
      mostrar({ tipo: "no", titulo: "Error", detalle: mensajeDe(e) });
    } finally {
      setOcupado(null);
      mutar(claveNodo(nodo.id));
      mutar(claveRecibo(nodo.id));
    }
  }

  const depositar = (aceptado: boolean) =>
    hacer(aceptado ? "ok" : "no", async () => {
      const r = await apiGarita.post<ResultadoDeposito>("/deposits", {
        idempotencyKey: `sim-${nuevaClave()}`,
        nodeId: nodo.id,
        accepted: aceptado,
        ...(aceptado ? { polymer: polimero, weightGrams: gramos } : { rejectionReason: rechazo }),
        capturedAt: new Date().toISOString(),
      });
      if (!aceptado) mostrar({ tipo: "no", titulo: "Objeto rechazado", detalle: rechazo });
      else
        mostrar({
          tipo: "ok",
          titulo: `${POLIMERO[polimero].nombre} · ${peso(gramos)}`,
          detalle: `+${cop(r.deposit.value_cop)} al recibo${r.lotSealed ? " · bloque sellado" : ""}`,
        });
    });

  const llenar = (nivel: number) =>
    hacer(`b${nivel}`, async () => {
      await apiGarita.post(`/nodes/${nodo.id}/telemetry`, { batteryPct: bateria, reportedAt: new Date().toISOString(), blocks: [{ level: nivel, fillRatio: 0.85 }] });
      mostrar({ tipo: "info", titulo: "Bloque al 85 %", detalle: "Se sella y se despacha una recolección" });
    });

  const enviarBateria = () =>
    hacer("bat", async () => {
      const b = nodo.blocks ?? [];
      await apiGarita.post(`/nodes/${nodo.id}/telemetry`, {
        batteryPct: bateria,
        reportedAt: new Date().toISOString(),
        blocks: b.map((x) => ({ level: x.level, fillRatio: Number(x.fill_ratio), locked: x.locked })),
      });
      mostrar({ tipo: "info", titulo: `Batería ${bateria} %`, detalle: bateria < 20 ? "Genera alerta de batería baja" : "Telemetría enviada" });
    });

  const puerta = () =>
    hacer("puerta", async () => {
      await apiGarita.post(`/nodes/${nodo.id}/rear-door/verify`, { token: token.trim() });
      setToken("");
      mostrar({ tipo: "info", titulo: "Puerta trasera abierta", detalle: "El driver puede sacar el saco sellado" });
    });

  return (
    <div className={s.sim}>
      <fieldset>
        <legend>Compuerta</legend>
        <div className={s.chips}>
          {polimeros.map((p) => (
            <button key={p} type="button" aria-pressed={p === polimero} onClick={() => setPolimero(p)} style={{ "--c": POLIMERO[p].color } as React.CSSProperties}>
              {POLIMERO[p].nombre}
            </button>
          ))}
        </div>
        <label className={s.rango}>
          <span>Peso</span>
          <input type="range" min={10} max={1500} step={2} value={gramos} onChange={(e) => setGramos(Number(e.target.value))} />
          <b>{peso(gramos)}</b>
        </label>
        <button type="button" className={s.accion} data-tono="ok" onClick={() => depositar(true)} disabled={!!ocupado}>
          <CheckCircle2 size={17} /> {ocupado === "ok" ? "Enviando…" : "Envase aceptado"}
        </button>
        <div className={s.fila}>
          <select value={rechazo} onChange={(e) => setRechazo(e.target.value)} aria-label="Motivo del rechazo">
            {RECHAZOS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <button type="button" className={s.accion} data-tono="no" onClick={() => depositar(false)} disabled={!!ocupado}>
            <XCircle size={17} /> Rechazar
          </button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Sensores</legend>
        <div className={s.chips}>
          {(nodo.blocks ?? []).map((b) => (
            <button key={b.id} type="button" onClick={() => llenar(b.level)} disabled={!!ocupado || b.locked} title="Reporta el bloque al 85 %">
              <PackageCheck size={14} /> Llenar {infoPolimero(b.polymer).nombre}
            </button>
          ))}
        </div>
        <label className={s.rango}>
          <span>
            <BatteryMedium size={15} />
          </span>
          <input type="range" min={0} max={100} value={bateria} onChange={(e) => setBateria(Number(e.target.value))} />
          <b>{bateria} %</b>
        </label>
        <button type="button" className={s.accion} onClick={enviarBateria} disabled={!!ocupado}>
          Enviar telemetría
        </button>
      </fieldset>

      <fieldset>
        <legend>Puerta trasera</legend>
        <div className={s.fila}>
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Token del driver" aria-label="Token de la puerta trasera" />
          <button type="button" className={s.accion} onClick={puerta} disabled={!!ocupado || token.trim().length < 10}>
            <DoorOpen size={17} /> Validar
          </button>
        </div>
      </fieldset>
    </div>
  );
}
