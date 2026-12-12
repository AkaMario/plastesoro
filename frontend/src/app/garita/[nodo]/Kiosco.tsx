"use client";
// Pantalla de la garita (kiosco de 1,60 m): QR dinámico que rota cada 30 s, bloques por polímero y
// bitácora. El panel "Simulador" hace de hardware para la demo: manda depósitos aceptados o
// rechazados (POST /deposits, sin userId → la API los asigna a la sesión QR abierta), telemetría
// (POST /nodes/:id/telemetry) y valida el token de la puerta trasera del driver.
// Con AUTH_ENABLED=true estas llamadas deben ir firmadas con HMAC desde el servidor de Next,
// nunca desde el navegador (la llave de la caneca no puede llegar al cliente).
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft, BatteryMedium, CheckCircle2, DoorOpen, Lock, PackageCheck, ScanLine, SlidersHorizontal, Wrench, X, XCircle } from "lucide-react";
import { api, mensajeDe, nuevaClave } from "@/lib/api";
import { mutar, useConsulta } from "@/lib/consulta";
import { POLIMERO, cop, haceCuanto, infoPolimero, num, peso } from "@/lib/formato";
import type { EventoNodo, Nodo, Polimero, QrNodo, ResultadoDeposito } from "@/lib/tipos";
import Logo from "@/components/marca/Logo";
import s from "./garita.module.css";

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
  const nodo = useConsulta<Nodo>(`/nodes/${id}`, { cadaMs: 3000 });
  const eventos = useConsulta<EventoNodo[]>(`/nodes/${id}/events?limit=6`, { cadaMs: 4000 });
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
          <section className={s.centro}>
            <CodigoQr nodoId={id} />
            <div className={s.instrucciones}>
              <h1>
                Escanea, deposita
                <br />y <em>gana</em>.
              </h1>
              <ol>
                <li>Abre la app Plastesoro y toca Escanear.</li>
                <li>Apunta a este código: tienes 2 minutos.</li>
                <li>Mete un envase a la vez por la compuerta.</li>
              </ol>
              {multiplicador > 1 && <span className={s.bono}>Esta zona paga ×{num(multiplicador)}</span>}
            </div>
          </section>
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

/* ------------------------------------------------------------------ QR rotativo */
function CodigoQr({ nodoId }: { nodoId: string }) {
  const qr = useConsulta<QrNodo>(`/nodes/${nodoId}/qr`, { cadaMs: 25000 });
  const [svg, setSvg] = useState("");
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    if (!qr.datos) return;
    // El QR lleva un enlace a la app: con la cámara del celular abre /app/escanear y reclama solo.
    const texto = `${window.location.origin}/app/escanear?t=${encodeURIComponent(qr.datos.token)}`;
    QRCode.toString(texto, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#03301f", light: "#00000000" } }).then(setSvg);
  }, [qr.datos]);

  useEffect(() => {
    const t = window.setInterval(() => setAhora(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  const vence = qr.datos ? new Date(qr.datos.expiresAt).getTime() : 0;
  const ttl = qr.datos?.ttlSeconds ?? 30;
  const quedan = Math.max(0, Math.ceil((vence - ahora) / 1000));

  return (
    <div className={s.qr}>
      <div className={s.qrCaja} data-vencido={(qr.datos && quedan === 0) || undefined}>
        {svg ? <div className={s.qrSvg} dangerouslySetInnerHTML={{ __html: svg }} /> : <ScanLine size={64} />}
      </div>
      <div className={s.qrTiempo}>
        <i style={{ width: `${(quedan / ttl) * 100}%` }} />
      </div>
      <small>{qr.error ? mensajeDe(qr.error) : `Código nuevo en ${quedan} s`}</small>
    </div>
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
      mutar(`/nodes/${nodo.id}`);
      mutar("/deposits");
    }
  }

  const depositar = (aceptado: boolean) =>
    hacer(aceptado ? "ok" : "no", async () => {
      const r = await api.post<ResultadoDeposito>("/deposits", {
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
          detalle: r.deposit.user_id ? `+${cop(r.deposit.value_cop)} en validación${r.lotSealed ? " · bloque sellado" : ""}` : "Sin sesión abierta: depósito anónimo",
        });
    });

  const llenar = (nivel: number) =>
    hacer(`b${nivel}`, async () => {
      await api.post(`/nodes/${nodo.id}/telemetry`, { batteryPct: bateria, reportedAt: new Date().toISOString(), blocks: [{ level: nivel, fillRatio: 0.85 }] });
      mostrar({ tipo: "info", titulo: "Bloque al 85 %", detalle: "Se sella y se despacha una recolección" });
    });

  const enviarBateria = () =>
    hacer("bat", async () => {
      const b = nodo.blocks ?? [];
      await api.post(`/nodes/${nodo.id}/telemetry`, {
        batteryPct: bateria,
        reportedAt: new Date().toISOString(),
        blocks: b.map((x) => ({ level: x.level, fillRatio: Number(x.fill_ratio), locked: x.locked })),
      });
      mostrar({ tipo: "info", titulo: `Batería ${bateria} %`, detalle: bateria < 20 ? "Genera alerta de batería baja" : "Telemetría enviada" });
    });

  const puerta = () =>
    hacer("puerta", async () => {
      await api.post(`/nodes/${nodo.id}/rear-door/verify`, { token: token.trim() });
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
