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
  DISPUTED: [],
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
export const LEDGER_ENTRY_TYPES = ['HOLD', 'RELEASE', 'REVERSAL', 'PAYOUT'] as const;
export type LedgerEntryType = (typeof LEDGER_ENTRY_TYPES)[number];

/** Roles RBAC. */
export const ROLES = [
  'CITIZEN',
  'DRIVER',
  'FLEET_OPERATOR',
  'VALIDATOR_P2',
  'B2B_ADMIN',
  'SYSTEM_NODE',
] as const;
export type Role = (typeof ROLES)[number];

/** Umbral de llenado de un bloque que dispara la orden de recolección. */
export const BLOCK_FILL_PICKUP_THRESHOLD = 0.8;

/** Evento que emite la garita (o el simulador) al aceptar o rechazar un depósito. */
export interface DepositEvent {
  idempotencyKey: string;
  nodeId: string;
  blockId: string;
  userId: string;
  accepted: boolean;
  polymer?: 'PET' | 'HDPE' | 'PP' | 'LDPE' | 'OTRO';
  weightGrams?: number;
  photoUrl?: string;
  capturedAt: string; // ISO 8601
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
