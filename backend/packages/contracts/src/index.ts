/**
 * Contratos compartidos de Plastesoro.
 * Fuente: docs/ARQUITECTURA.md (secciones 5 y 6). Si cambias algo aquí, el CI
 * vuelve a validar todos los módulos porque todos dependen de estos tipos.
 */

/** Estados del ciclo de vida de un lote (FSM). */
export const LOT_STATES = [
  'CAPTURED_PENDING_AUDIT',
  'BLOCK_LOCKED_AWAITING_PICKUP',
  'IN_TRANSIT',
  'AUDITED_APPROVED',
  'SETTLED',
  'REJECTED',
  'DISPUTED',
] as const;
export type LotState = (typeof LOT_STATES)[number];

/** Transiciones permitidas. Cualquier otra se rechaza. */
export const LOT_TRANSITIONS: Readonly<Record<LotState, readonly LotState[]>> = {
  CAPTURED_PENDING_AUDIT: ['BLOCK_LOCKED_AWAITING_PICKUP', 'REJECTED', 'DISPUTED'],
  BLOCK_LOCKED_AWAITING_PICKUP: ['IN_TRANSIT', 'REJECTED', 'DISPUTED'],
  IN_TRANSIT: ['AUDITED_APPROVED', 'REJECTED', 'DISPUTED'],
  AUDITED_APPROVED: ['SETTLED'],
  SETTLED: [],
  REJECTED: [],
  // La disputa se resuelve con una reinspección en Punto 2 (ver tabla inspections).
  DISPUTED: ['AUDITED_APPROVED', 'REJECTED'],
};

export function canTransition(from: LotState, to: LotState): boolean {
  return LOT_TRANSITIONS[from].includes(to);
}

export class InvalidLotTransitionError extends Error {
  constructor(
    public readonly from: LotState,
    public readonly to: LotState,
  ) {
    super(`Transición de lote no permitida: ${from} -> ${to}`);
    this.name = 'InvalidLotTransitionError';
  }
}

/** Devuelve el nuevo estado o lanza InvalidLotTransitionError. */
export function transitionLot(from: LotState, to: LotState): LotState {
  if (!canTransition(from, to)) throw new InvalidLotTransitionError(from, to);
  return to;
}

export function isTerminalLotState(state: LotState): boolean {
  return LOT_TRANSITIONS[state].length === 0;
}

/** Estado que ve el usuario en su billetera para cada estado del lote. */
export const WALLET_STATUS: Readonly<Record<LotState, 'EN VALIDACIÓN' | 'EN TRÁNSITO' | 'AUDITADO' | 'PAGADO' | 'RECHAZADO' | 'EN DISPUTA'>> = {
  CAPTURED_PENDING_AUDIT: 'EN VALIDACIÓN',
  BLOCK_LOCKED_AWAITING_PICKUP: 'EN VALIDACIÓN',
  IN_TRANSIT: 'EN TRÁNSITO',
  AUDITED_APPROVED: 'AUDITADO',
  SETTLED: 'PAGADO',
  REJECTED: 'RECHAZADO',
  DISPUTED: 'EN DISPUTA',
};

/** Movimientos del ledger inmutable de doble entrada (append-only). */
export const LEDGER_ENTRY_TYPES = [
  'HOLD',
  'ADVANCE',
  'RELEASE',
  'REVERSAL',
  'PAYOUT',
  'PAYOUT_SETTLED',
  'PAYOUT_REVERSAL',
  /** Depósito anónimo: su valor queda por pagar en el recibo de la garita. */
  'RECEIPT_HOLD',
  /** Recibo cobrado en el punto de canje (efectivo, o pasa a bono). */
  'RECEIPT_REDEEMED',
  /** Bono usado en un comercio aliado. */
  'VOUCHER_REDEEMED',
  /** Recibo o bono vencido sin cobrar: el valor vuelve a la plataforma. */
  'RECEIPT_EXPIRED',
  'VOUCHER_EXPIRED',
] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

/**
 * Tipos de cuenta del ledger. Cada titular (usuario, organización o plataforma) tiene
 * una cuenta por tipo. Saldo retirable del usuario = DISPONIBLE + ADELANTO.
 */
export const LEDGER_ACCOUNT_KINDS = [
  'EN_VALIDACION',
  'ADELANTO',
  'DISPONIBLE',
  'POR_COBRAR',
  'ESCROW_FONDEO',
  'INGRESOS',
  'PAGOS_SALIENTES',
  /** Retiros solicitados que el proveedor de pagos aún no confirma. */
  'PAGOS_EN_TRANSITO',
  /** Valor de los recibos impresos que aún no se cobran. */
  'RECIBOS_POR_PAGAR',
  /** Valor de los bonos emitidos que aún no se usan en un comercio. */
  'BONOS_POR_REDIMIR',
] as const;
export type LedgerAccountKind = (typeof LEDGER_ACCOUNT_KINDS)[number];

/** Polímeros que clasifica la garita. */
export const POLYMERS = ['PET', 'HDPE', 'PP', 'LDPE', 'OTRO'] as const;
export type Polymer = (typeof POLYMERS)[number];

/** Multiplicador de valor por tipo de zona (incentiva recoger donde más contamina). */
export const ZONE_MULTIPLIERS = {
  ESTABLECIMIENTO: 1.0,
  PLAYA: 1.25,
  CANO: 1.55,
} as const;
export type ZoneKind = keyof typeof ZONE_MULTIPLIERS;

/** Fracción del valor retenido que se adelanta a usuarios verificados de confianza. */
export const ADVANCE_RATIO = 0.6;
/** Trust score mínimo (0..100) para recibir adelanto. */
export const ADVANCE_MIN_TRUST_SCORE = 70;

/** Tópicos MQTT entre la garita y la nube. */
export const MQTT_TOPICS = {
  telemetry: (nodeId: string) => `plastesoro/nodes/${nodeId}/telemetry`,
  deposits: (nodeId: string) => `plastesoro/nodes/${nodeId}/deposits`,
  commands: (nodeId: string) => `plastesoro/nodes/${nodeId}/commands`,
  allTelemetry: 'plastesoro/nodes/+/telemetry',
  allDeposits: 'plastesoro/nodes/+/deposits',
} as const;

/** Roles RBAC. */
export const ROLES = [
  'CITIZEN',
  'DRIVER',
  'FLEET_OPERATOR',
  'VALIDATOR_P2',
  'B2B_ADMIN',
  'SYSTEM_NODE',
  /** Operación de Plastesoro: pasa todas las reglas de rol y de dueño del recurso. */
  'PLATFORM_ADMIN',
  /** Cajero de un punto de canje: valida recibos y entrega efectivo o bonos. */
  'REDEMPTION_CASHIER',
  /** Comercio aliado (restaurante, café, tienda): valida los bonos. */
  'MERCHANT',
] as const;
export type Role = (typeof ROLES)[number];

// ───────────── Pagos reales (payouts) ─────────────

/** Ciclo de un retiro: REQUESTED → PROCESSING → PAID | FAILED; CANCELLED antes de enviarse. */
export const PAYOUT_STATUSES = ['REQUESTED', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED'] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const PAYOUT_TRANSITIONS: Readonly<Record<PayoutStatus, readonly PayoutStatus[]>> = {
  REQUESTED: ['PROCESSING', 'PAID', 'FAILED', 'CANCELLED'],
  PROCESSING: ['PAID', 'FAILED'],
  PAID: [],
  FAILED: [],
  CANCELLED: [],
};

/** Destinos de retiro. BRE_B = llave del sistema de pagos inmediatos del Banco de la República. */
export const PAYOUT_METHOD_TYPES = ['NEQUI', 'DAVIPLATA', 'CUENTA_BANCARIA', 'BRE_B'] as const;
export type PayoutMethodType = (typeof PAYOUT_METHOD_TYPES)[number];

/** Proveedores de dispersión. SANDBOX simula; WOMPI queda apagado hasta tener credenciales. */
export const PAYOUT_PROVIDERS = ['SANDBOX', 'WOMPI'] as const;
export type PayoutProviderName = (typeof PAYOUT_PROVIDERS)[number];

// ───────────── Verificación de identidad (KYC) ─────────────

export const KYC_DOCUMENT_TYPES = ['CC', 'CE', 'PPT', 'PASAPORTE', 'NIT'] as const;
export type KycDocumentType = (typeof KYC_DOCUMENT_TYPES)[number];
export const KYC_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type KycStatus = (typeof KYC_STATUSES)[number];

// ───────────── Auditoría operativa ─────────────

/** Motivos de cambio del trust score (cada cambio queda en trust_events). */
export const TRUST_EVENT_REASONS = ['INITIAL', 'LOT_SETTLED', 'LOT_REJECTED_OFFENDER', 'LOT_REJECTED_SHARED', 'MANUAL'] as const;
export type TrustEventReason = (typeof TRUST_EVENT_REASONS)[number];

/** Eventos de la garita que quedan en la bitácora append-only node_events. */
export const NODE_EVENT_TYPES = [
  'REAR_DOOR_OPENED',
  'REAR_DOOR_DENIED',
  'GATE_REJECTED',
  'BLOCK_SEALED',
  'BLOCK_EMPTIED',
  'STATUS_CHANGED',
  'LOW_BATTERY',
  'MAINTENANCE_OPENED',
  'MAINTENANCE_CLOSED',
] as const;
export type NodeEventType = (typeof NODE_EVENT_TYPES)[number];

/** Batería por debajo de este porcentaje genera alerta. */
export const LOW_BATTERY_PCT = 20;

/**
 * Cadena que firma la caneca en cada petición HTTP (headers x-node-id, x-node-timestamp en ms y
 * x-node-signature = hex(HMAC-SHA256(llave del nodo, esta cadena))). path incluye la query.
 */
export function nodeRequestSigningPayload(method: string, path: string, timestampMs: string, bodySha256Hex: string): string {
  return `${method.toUpperCase()}\n${path}\n${timestampMs}\n${bodySha256Hex}`;
}

/** Umbral de llenado de un bloque que dispara la orden de recolección. */
export const BLOCK_FILL_PICKUP_THRESHOLD = 0.8;

/** Evento que emite la garita (o el simulador) al aceptar o rechazar un depósito. */
export interface DepositEvent {
  idempotencyKey: string;
  nodeId: string;
  /** Si falta, la nube elige el primer bloque abierto en cascada. */
  blockId?: string;
  /** Si falta, se usa la sesión QR abierta en el nodo. */
  userId?: string;
  accepted: boolean;
  polymer?: Polymer;
  weightGrams?: number;
  photoUrl?: string;
  /** Motivo del rechazo de la compuerta (metal, líquido, no apto...). */
  rejectionReason?: string;
  capturedAt: string; // ISO 8601
  /** HMAC-SHA256 en hex de depositSigningPayload(evento) con la llave de la caneca. */
  signature?: string;
}

/** Texto canónico que firma la caneca con HMAC-SHA256. */
export function depositSigningPayload(
  e: Pick<DepositEvent, 'idempotencyKey' | 'nodeId' | 'blockId' | 'userId' | 'accepted' | 'polymer' | 'weightGrams' | 'capturedAt'>,
): string {
  return [
    e.idempotencyKey,
    e.nodeId,
    e.blockId ?? '',
    e.userId ?? '',
    e.accepted ? '1' : '0',
    e.polymer ?? '',
    e.weightGrams ?? '',
    e.capturedAt,
  ].join('|');
}

/** Telemetría periódica de un bloque/locker de la garita. */
export interface BlockTelemetry {
  nodeId: string;
  blockId: string;
  fillRatio: number; // 0..1
  locked: boolean;
  reportedAt: string; // ISO 8601
}

export function shouldDispatchPickup(t: Pick<BlockTelemetry, 'fillRatio'>): boolean {
  return t.fillRatio >= BLOCK_FILL_PICKUP_THRESHOLD;
}

export interface LedgerEntry {
  id: string;
  lotId: string;
  type: LedgerEntryType;
  amountCop: number;
  account: string;
  prevHash: string | null;
  hash: string;
  createdAt: string; // ISO 8601
}

// ───────────────────────── Rachas de reciclaje ─────────────────────────

/** Un día cuenta si el usuario tuvo al menos un depósito ACEPTADO ese día en esta zona horaria. */
export const STREAK_TIMEZONE = 'America/Bogota';
/** Cada cuántos días de racha se gana un congelador, y cuántos se pueden acumular. */
export const STREAK_FREEZE_EVERY_DAYS = 7;
export const STREAK_MAX_FREEZES = 2;

export interface StreakMilestone {
  days: number;
  name: string;
  badge: string;
  description: string;
}

/** Hitos de racha (también sembrados en la tabla streak_milestones). */
export const STREAK_MILESTONES: readonly StreakMilestone[] = [
  { days: 3, name: 'Arranque', badge: 'semilla', description: '3 días seguidos reciclando' },
  { days: 7, name: 'Semana limpia', badge: 'ola', description: '7 días seguidos reciclando' },
  { days: 14, name: 'Guardián de la playa', badge: 'caracol', description: '14 días seguidos reciclando' },
  { days: 30, name: 'Mes del mar', badge: 'tortuga', description: '30 días seguidos reciclando' },
  { days: 60, name: 'Héroe costero', badge: 'manglar', description: '60 días seguidos reciclando' },
  { days: 100, name: 'Leyenda de Cartagena', badge: 'tesoro', description: '100 días seguidos reciclando' },
];

export interface StreakState {
  currentDays: number;
  longestDays: number;
  freezesAvailable: number;
  freezesUsed: number;
  currentStartDate: string | null; // YYYY-MM-DD
  lastActivityDate: string | null; // YYYY-MM-DD
}

export interface StreakSummary extends StreakState {
  userId: string;
  /** Racha vigente que se muestra hoy (0 si ya se rompió aunque no haya llegado otro depósito). */
  displayedDays: number;
  activeToday: boolean;
  /** Aún no recicla hoy y la racha se pierde (o gasta un congelador) si no lo hace. */
  atRisk: boolean;
  nextMilestone: StreakMilestone | null;
  daysToNextMilestone: number | null;
  achievements: { days: number; name: string; badge: string; achievedAt: string }[];
  /** Reservado: bono futuro en COP por rachas. Hoy las rachas no mueven dinero. */
  bonusCop: 0;
}

const dayNumber = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000);

/** Fecha YYYY-MM-DD de un instante en hora de Colombia (UTC−5, sin horario de verano). */
export function streakDay(at: Date | string): string {
  const t = new Date(at).getTime() - 5 * 3600 * 1000;
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * Calcula la racha a partir de los días con actividad (YYYY-MM-DD, en cualquier orden).
 * Día siguiente suma 1; un solo día perdido se cubre con un congelador si hay; si no, se reinicia.
 */
export function computeStreak(days: readonly string[]): StreakState {
  const sorted = [...new Set(days)].sort();
  const s: StreakState = { currentDays: 0, longestDays: 0, freezesAvailable: 0, freezesUsed: 0, currentStartDate: null, lastActivityDate: null };
  for (const d of sorted) {
    const gap = s.lastActivityDate ? dayNumber(d) - dayNumber(s.lastActivityDate) : Infinity;
    if (gap === 1) {
      s.currentDays++;
    } else if (gap === 2 && s.freezesAvailable > 0) {
      s.freezesAvailable--;
      s.freezesUsed++;
      s.currentDays++;
    } else {
      s.currentDays = 1;
      s.currentStartDate = d;
    }
    if (s.currentDays % STREAK_FREEZE_EVERY_DAYS === 0) {
      s.freezesAvailable = Math.min(STREAK_MAX_FREEZES, s.freezesAvailable + 1);
    }
    s.longestDays = Math.max(s.longestDays, s.currentDays);
    s.lastActivityDate = d;
  }
  return s;
}

/** Racha que se muestra hoy: se considera rota si pasó más tiempo del que cubren los congeladores. */
export function displayedStreak(s: StreakState, today: string): { days: number; activeToday: boolean; atRisk: boolean } {
  if (!s.lastActivityDate) return { days: 0, activeToday: false, atRisk: false };
  const gap = dayNumber(today) - dayNumber(s.lastActivityDate);
  if (gap <= 0) return { days: s.currentDays, activeToday: true, atRisk: false };
  if (gap === 1 || (gap === 2 && s.freezesAvailable > 0)) return { days: s.currentDays, activeToday: false, atRisk: true };
  return { days: 0, activeToday: false, atRisk: false };
}

/** Siguiente hito por alcanzar. */
export function nextStreakMilestone(currentDays: number): StreakMilestone | null {
  return STREAK_MILESTONES.find((m) => m.days > currentDays) ?? null;
}

// ───────────── Recibos y bonos ─────────────

/** Qué elige la persona en la pantalla de la garita antes de imprimir el recibo. */
export const RECEIPT_CHOICES = ['CASH', 'VOUCHER'] as const;
export type ReceiptChoice = (typeof RECEIPT_CHOICES)[number];

export const RECEIPT_STATUSES = ['OPEN', 'ISSUED', 'REDEEMED', 'EXPIRED'] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

/** Días que tiene la persona para cobrar un recibo o usar un bono. */
export const RECEIPT_TTL_DAYS = 20;
export const VOUCHER_TTL_DAYS = 20;

/** El bono vale este porcentaje más que el recibo: la diferencia la pone el comercio aliado. */
export const VOUCHER_BONUS_PCT = 20;
export function voucherValue(baseCop: number): number {
  return Math.round((baseCop * (100 + VOUCHER_BONUS_PCT)) / 100);
}

/** Sin depósitos en este tiempo, la garita imprime sola el recibo abierto (elige efectivo). */
export const RECEIPT_IDLE_SECONDS = 90;

/** Código corto, sin letras ambiguas, para imprimir y dictar: «R-7KQ4-M2XP». */
export const RECEIPT_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function formatReceiptCode(prefix: 'R' | 'B', random: Uint8Array): string {
  const chars = Array.from(random.slice(0, 8), (b) => RECEIPT_CODE_ALPHABET[b % RECEIPT_CODE_ALPHABET.length]).join('');
  return `${prefix}-${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}
export const RECEIPT_CODE_REGEX = /^[RB]-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;
