// Formatos y etiquetas para mostrar datos de la API a personas (es-CO).
import type { EstadoLote, Polimero, Rol, TipoMedio } from "./tipos";

const pesos = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const numero = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 1 });

export const cop = (n: number | string | null | undefined) => pesos.format(Number(n ?? 0));
export const num = (n: number | string | null | undefined) => numero.format(Number(n ?? 0));
/** Gramos → "1,2 kg" o "350 g". */
export const peso = (g: number | null | undefined) => {
  const v = Number(g ?? 0);
  return v >= 1000 ? `${numero.format(v / 1000)} kg` : `${Math.round(v)} g`;
};
export const distancia = (m: number) => (m >= 1000 ? `${numero.format(m / 1000)} km` : `${Math.round(m)} m`);

export function fecha(iso: string | null | undefined, conHora = true) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CO", conHora ? { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", year: "numeric" });
}

export function haceCuanto(iso: string | null | undefined) {
  if (!iso) return "—";
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "ahora";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  if (s < 86400 * 7) return `hace ${Math.round(s / 86400)} d`;
  return fecha(iso, false);
}

export const ROL_NOMBRE: Record<Rol, string> = {
  CITIZEN: "Reciclador",
  DRIVER: "Driver",
  FLEET_OPERATOR: "Operador de flota",
  VALIDATOR_P2: "Operario Punto 2",
  B2B_ADMIN: "Empresa",
  SYSTEM_NODE: "Garita",
  PLATFORM_ADMIN: "Admin Plastesoro",
  REDEMPTION_CASHIER: "Punto de canje",
  MERCHANT: "Comercio aliado",
};

export const POLIMERO: Record<Polimero, { nombre: string; ejemplo: string; color: string }> = {
  PET: { nombre: "PET", ejemplo: "Botellas de agua y gaseosa", color: "#3aa6c9" },
  HDPE: { nombre: "HDPE", ejemplo: "Envases de leche y detergente", color: "#6cc93a" },
  PP: { nombre: "PP", ejemplo: "Tapas y vasos", color: "#e2a93b" },
  LDPE: { nombre: "LDPE", ejemplo: "Bolsas y películas", color: "#b27ad6" },
  OTRO: { nombre: "Otro", ejemplo: "Plástico mixto", color: "#8a9a8f" },
};

/** Bloque sin polímero asignado (p. ej. el nivel 4 de la caneca, de reserva). */
export const SIN_POLIMERO = { nombre: "Sin asignar", ejemplo: "Bloque de reserva", color: "#8a9a8f" };

/** Datos de presentación de un polímero; tolera bloques con `polymer` nulo. */
export function infoPolimero(p: Polimero | null | undefined) {
  return (p && POLIMERO[p]) || SIN_POLIMERO;
}

export type Tono = "neutro" | "info" | "exito" | "aviso" | "peligro" | "marca";

/** Etiquetas de la billetera (contrato WALLET_STATUS) y paso de la línea de tiempo. */
export const ESTADO_LOTE: Record<EstadoLote, { etiqueta: string; tono: Tono; paso: number; detalle: string }> = {
  CAPTURED_PENDING_AUDIT: { etiqueta: "En validación", tono: "info", paso: 0, detalle: "Tu plástico está en la caneca, esperando a que se llene el bloque." },
  BLOCK_LOCKED_AWAITING_PICKUP: { etiqueta: "Sellado", tono: "info", paso: 1, detalle: "El bloque se selló con precinto y espera al driver." },
  IN_TRANSIT: { etiqueta: "En tránsito", tono: "aviso", paso: 2, detalle: "Un driver lo lleva al Punto 2 para pesarlo." },
  AUDITED_APPROVED: { etiqueta: "Auditado", tono: "exito", paso: 3, detalle: "Punto 2 lo pesó y aprobó. El pago se está liberando." },
  SETTLED: { etiqueta: "Pagado", tono: "exito", paso: 4, detalle: "El dinero ya está en tu saldo disponible." },
  REJECTED: { etiqueta: "Rechazado", tono: "peligro", paso: -1, detalle: "Punto 2 rechazó el lote. El adelanto se descuenta." },
  DISPUTED: { etiqueta: "En disputa", tono: "aviso", paso: -1, detalle: "Hay una reclamación abierta; se hará una reinspección." },
};

export const MEDIO_NOMBRE: Record<TipoMedio, string> = {
  NEQUI: "Nequi",
  DAVIPLATA: "Daviplata",
  CUENTA_BANCARIA: "Cuenta bancaria",
  BRE_B: "Bre-B",
};

export const RETIRO_ESTADO: Record<string, { etiqueta: string; tono: Tono }> = {
  REQUESTED: { etiqueta: "Solicitado", tono: "info" },
  PROCESSING: { etiqueta: "Procesando", tono: "aviso" },
  PAID: { etiqueta: "Pagado", tono: "exito" },
  FAILED: { etiqueta: "Falló", tono: "peligro" },
  CANCELLED: { etiqueta: "Cancelado", tono: "neutro" },
};

export const MOVIMIENTO: Record<string, string> = {
  HOLD: "Depósito retenido",
  ADVANCE: "Adelanto",
  RELEASE: "Pago liberado",
  REVERSAL: "Reverso",
  PAYOUT: "Retiro solicitado",
  PAYOUT_SETTLED: "Retiro pagado",
  PAYOUT_REVERSAL: "Retiro devuelto",
};

export const iniciales = (nombre: string | null | undefined) =>
  (nombre ?? "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

export const ESTADO_ORDEN: Record<string, { etiqueta: string; tono: Tono }> = {
  PENDING: { etiqueta: "Disponible", tono: "info" },
  ASSIGNED: { etiqueta: "Asignada", tono: "aviso" },
  IN_PROGRESS: { etiqueta: "En ruta", tono: "exito" },
  DELIVERED: { etiqueta: "Entregada", tono: "neutro" },
  CANCELLED: { etiqueta: "Cancelada", tono: "peligro" },
};

/** Distancia aproximada en metros entre dos puntos (haversine). */
export function metrosEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = 6371000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}
