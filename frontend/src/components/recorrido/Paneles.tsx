// Contenido 2D del recorrido: capas que se ven sobre el 3D (pantalla del kiosco, recibo, bono…) y
// paneles a pantalla completa para los pasos sin modelo (Punto 2, reparto, certificado, dinero).
import { Banknote, CheckCircle2, Lock, PackageCheck, ScanLine, ShieldCheck, Store, Truck, XCircle } from "lucide-react";
import Tiquete from "@/components/recibo/Tiquete";
import TiqueteBono from "@/components/recibo/TiqueteBono";
import { GANADORES, REPARTO } from "@/components/intro/datos";
import { cop } from "@/lib/formato";
import type { Recibo } from "@/lib/tipos";
import { BONO_EJEMPLO, RECIBO_EJEMPLO, type Capa as TipoCapa, type Eleccion, type Panel as TipoPanel } from "./historias";
import s from "./recorrido.module.css";

const HOY = "2026-12-12T10:00:00-05:00";
const VENCE = "2027-01-01T10:00:00-05:00";

function reciboEjemplo(eleccion: Eleccion): Recibo {
  return {
    id: "demo",
    code: RECIBO_EJEMPLO.code,
    status: "ISSUED",
    choice: eleccion,
    nodeCode: "CTG-BOC-01",
    nodeName: "Playa de Bocagrande",
    depositsCount: RECIBO_EJEMPLO.envases,
    weightG: RECIBO_EJEMPLO.gramos,
    valueCop: RECIBO_EJEMPLO.valor,
    payoutCop: eleccion === "VOUCHER" ? BONO_EJEMPLO.valor : RECIBO_EJEMPLO.valor,
    issuedAt: HOY,
    expiresAt: VENCE,
    redeemedAt: null,
    redeemable: true,
  };
}

const Ok = ({ children }: { children: React.ReactNode }) => (
  <li className={s.ok}>
    <CheckCircle2 size={18} /> {children}
  </li>
);

// ------------------------------------------------------------------------------------- capas
export function Capa({ capa, eleccion, onElegir }: { capa: TipoCapa; eleccion: Eleccion; onElegir: (e: Eleccion) => void }) {
  switch (capa) {
    case "kioscoInicio":
      return (
        <div className={s.kiosco}>
          <small>Garita CTG-BOC-01</small>
          <strong>Deposita, elige y cobra.</strong>
          <p>Mete los envases de uno en uno. Llevas {cop(0)}</p>
        </div>
      );
    case "kioscoAcepta":
      return (
        <div className={s.kiosco} data-tono="ok">
          <small>PET · 32 g</small>
          <strong>
            <CheckCircle2 size={22} /> Envase aceptado
          </strong>
          <p>
            +{cop(155)} · Llevas <b>{cop(155)}</b>
          </p>
        </div>
      );
    case "kioscoRechazo":
      return (
        <div className={s.kiosco} data-tono="error">
          <small>Compuerta cerrada 4 s</small>
          <strong>
            <XCircle size={22} /> Lata de aluminio
          </strong>
          <p>No es apta. Retírala y deposita solo plástico.</p>
        </div>
      );
    case "bloques":
      return (
        <div className={s.bloques}>
          <small>Nivel de los bloques</small>
          {[
            ["PET", 86, "#7cd678"],
            ["HDPE", 41, "#14a0aa"],
            ["PP", 23, "#e8b04a"],
            ["LDPE", 11, "#c9b8f0"],
          ].map(([n, v, c]) => (
            <div key={n} className={s.bloque}>
              <span>{n}</span>
              <i>
                <b style={{ width: `${v}%`, background: c as string }} />
              </i>
              <em>{Number(v) >= 80 ? <><Lock size={12} /> Sellado</> : `${v} %`}</em>
            </div>
          ))}
        </div>
      );
    case "elegir":
      return (
        <div className={s.kiosco} data-grande>
          <small>Llevas</small>
          <strong className={s.cifra}>{cop(RECIBO_EJEMPLO.valor)}</strong>
          <p>
            {RECIBO_EJEMPLO.envases} envases · 0,4 kg · ¿Cómo lo quieres?
          </p>
          <div className={s.opciones}>
            <button type="button" aria-pressed={eleccion === "CASH"} onClick={() => onElegir("CASH")}>
              <Banknote size={20} /> Dinero <b>{cop(RECIBO_EJEMPLO.valor)}</b>
            </button>
            <button type="button" aria-pressed={eleccion === "VOUCHER"} data-oro onClick={() => onElegir("VOUCHER")}>
              <Store size={20} /> Bono +20 % <b>{cop(BONO_EJEMPLO.valor)}</b>
            </button>
          </div>
        </div>
      );
    case "tiquete":
      return (
        <div className={s.salida}>
          <Tiquete recibo={reciboEjemplo(eleccion)} />
        </div>
      );
    case "pago":
      return eleccion === "VOUCHER" ? (
        <div className={s.salida}>
          <TiqueteBono codigo={BONO_EJEMPLO.code} valorCop={BONO_EJEMPLO.valor} vence={VENCE} />
        </div>
      ) : (
        <div className={s.kiosco} data-tono="ok">
          <small>Recibo {RECIBO_EJEMPLO.code} cobrado</small>
          <strong className={s.cifra}>{cop(RECIBO_EJEMPLO.valor)}</strong>
          <p>
            <Banknote size={18} /> Entregado en efectivo. Si alguien intenta usarlo de nuevo, se rechaza.
          </p>
        </div>
      );
    case "token":
      return (
        <div className={s.lista}>
          <small>Puerta trasera</small>
          <ul>
            <Ok>Orden OR-118 asignada a Carlos</Ok>
            <Ok>Token temporal válido</Ok>
            <Ok>Driver junto a la caneca</Ok>
          </ul>
          <strong>
            <ShieldCheck size={18} /> Cerradura abierta
          </strong>
        </div>
      );
    case "precinto":
      return (
        <div className={s.precinto}>
          <PackageCheck size={26} />
          <div>
            <small>Precinto</small>
            <strong>PRC-0412</strong>
            <span>Lote L-2041 · PET · 18,4 kg aprox.</span>
          </div>
          <em>EN TRÁNSITO</em>
        </div>
      );
    default:
      return null;
  }
}

// ------------------------------------------------------------------------------------- paneles
const KG = 18.4;

export function Panel({ panel }: { panel: TipoPanel }) {
  switch (panel) {
    case "orden":
      return (
        <div className={s.panel}>
          <div className={s.tarjeta}>
            <small>Orden de recogida</small>
            <h3>OR-118 · ruta agrupada</h3>
            <ul className={s.filas}>
              <li><span>CTG-BOC-01 · Bocagrande</span><b>PET 86 %</b></li>
              <li><span>CTG-BOC-02 · Laguito</span><b>HDPE 82 %</b></li>
              <li><span>CTG-CEN-04 · Centro</span><b>PET 80 %</b></li>
            </ul>
            <div className={s.pasitos}>
              <span><Truck size={16} /> Flota propia de la empresa</span>
              <span>→</span>
              <span><Truck size={16} /> Red abierta de drivers</span>
            </div>
            <p className={s.nota}>Si la flota propia no alcanza, la orden pasa a la red de drivers. Flete: {cop(KG * 350)}.</p>
          </div>
        </div>
      );
    case "punto2":
      return (
        <div className={s.panel}>
          <div className={s.tarjeta}>
            <small>Punto 2 · auditoría del lote L-2041</small>
            <div className={s.bascula}>
              <ScanLine size={22} />
              <strong>{KG.toLocaleString("es-CO")} kg</strong>
            </div>
            <ul>
              <Ok>Precinto PRC-0412 íntegro</Ok>
              <Ok>Pureza PET 94 %</Ok>
              <Ok>Peso coincide con los sensores (±3 %)</Ok>
            </ul>
            <div className={s.sello}>APROBADO</div>
          </div>
        </div>
      );
    case "reparto": {
      const total = REPARTO.reduce((a, r) => a + r.v, 0);
      return (
        <div className={s.panel}>
          <div className={s.tarjeta}>
            <small>Ledger · reparto de {cop(total)} por kg × {KG.toLocaleString("es-CO")} kg</small>
            <div className={s.barraReparto}>
              {REPARTO.map((r) => (
                <i key={r.t} style={{ flex: r.v, background: r.c }} title={r.t} />
              ))}
            </div>
            <ul className={s.filas}>
              {REPARTO.map((r) => (
                <li key={r.t}>
                  <span>
                    <i className={s.punto} style={{ background: r.c }} /> {r.t}
                  </span>
                  <b>{cop(Math.round(r.v * KG))}</b>
                </li>
              ))}
            </ul>
            <p className={s.nota}>Cada movimiento es un asiento de doble entrada que no se puede editar ni borrar.</p>
          </div>
        </div>
      );
    }
    case "certificado":
      return (
        <div className={s.panel}>
          <div className={s.certificado}>
            <ShieldCheck size={30} />
            <small>Certificado de aprovechamiento · Ley REP</small>
            <h3>Bebidas del Caribe (demo)</h3>
            <p>
              <b>{KG.toLocaleString("es-CO")} kg</b> de PET recuperados en Cartagena · lote L-2041
            </p>
            <code>REP-2026-00041</code>
            <span>Verificable por cualquiera en /verificar</span>
          </div>
        </div>
      );
    case "suscripcion":
      return (
        <div className={s.panel}>
          <div className={s.tarjeta}>
            <small>Facturación mensual de la empresa</small>
            <h3>{cop(2_000_000)} / mes</h3>
            <ul className={s.filas}>
              <li><span>20 canecas × {cop(100_000)}</span><b>{cop(2_000_000)}</b></li>
              <li><span>Plástico trazable recibido</span><b>1,2 t</b></li>
              <li><span>Certificados Ley REP</span><b>Incluidos</b></li>
            </ul>
          </div>
        </div>
      );
    case "aliado":
      return (
        <div className={s.panel}>
          <div className={s.tarjeta}>
            <small>Fritos de la Esquina · esta semana</small>
            <h3>37 bonos recibidos</h3>
            <ul className={s.filas}>
              <li><span>Valor de los bonos</span><b>{cop(54_760)}</b></li>
              <li><span>Clientes nuevos</span><b>37</b></li>
              <li><span>Ticket promedio adicional</span><b>{cop(3_200)}</b></li>
            </ul>
          </div>
        </div>
      );
    case "liquidacion":
      return (
        <div className={s.panel}>
          <div className={s.tarjeta}>
            <small>Liquidación semanal al comercio</small>
            <div className={s.flujoDinero}>
              <div><span>Bonos recibidos</span><b>{cop(54_760)}</b></div>
              <i>→</i>
              <div data-marca><span>Plastesoro paga</span><b>{cop(45_633)}</b></div>
              <i>+</i>
              <div data-oro><span>El comercio pone el 20 %</span><b>{cop(9_127)}</b></div>
            </div>
            <p className={s.nota}>En la hoja de ruta: hoy los bonos se registran en el ledger y la liquidación se hace por fuera.</p>
          </div>
        </div>
      );
    case "ganan":
      return (
        <div className={s.panel}>
          <div className={s.ganan}>
            {GANADORES.map((g) => (
              <div key={g.t}>
                <small>{g.t}</small>
                <strong>{cop(g.cifra).replace(",00", "")}</strong>
                <span>{g.unidad}</span>
                <p>{g.d}</p>
              </div>
            ))}
          </div>
        </div>
      );
  }
}
