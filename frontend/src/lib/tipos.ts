// Tipos de las respuestas de la API (campos de base en snake_case, calculados en camelCase).
// Los valores posibles salen de backend/packages/contracts; aquí se repiten para no acoplar el build.

export type Rol =
  | "CITIZEN"
  | "DRIVER"
  | "FLEET_OPERATOR"
  | "VALIDATOR_P2"
  | "B2B_ADMIN"
  | "SYSTEM_NODE"
  | "PLATFORM_ADMIN"
  | "REDEMPTION_CASHIER"
  | "MERCHANT";
export type Polimero = "PET" | "HDPE" | "PP" | "LDPE" | "OTRO";
export type EstadoLote =
  | "CAPTURED_PENDING_AUDIT"
  | "BLOCK_LOCKED_AWAITING_PICKUP"
  | "IN_TRANSIT"
  | "AUDITED_APPROVED"
  | "SETTLED"
  | "REJECTED"
  | "DISPUTED";

export interface Usuario {
  id: string;
  organization_id: string | null;
  role: Rol;
  full_name: string;
  email: string | null;
  phone: string | null;
  trust_score: number;
  verified: boolean;
  available?: boolean;
  /** Cajero: su punto de canje. Comercio aliado: su comercio. */
  redemption_point_id?: string | null;
  merchant_id?: string | null;
  created_at: string;
}

export interface AuthMe {
  authEnabled: boolean;
  linked: boolean;
  user: Usuario | null;
}

export interface Billetera {
  userId: string;
  enValidacionCop: number;
  adelantoCop: number;
  disponibleCop: number;
  retirableCop: number;
  deudaCop: number;
  retirosEnCursoCop: number;
}

export interface Movimiento {
  transaction_id: string;
  seq: number;
  type: "HOLD" | "ADVANCE" | "RELEASE" | "REVERSAL" | "PAYOUT" | "PAYOUT_SETTLED" | "PAYOUT_REVERSAL";
  lot_id: string | null;
  deposit_id: string | null;
  description: string | null;
  created_at: string;
  account_kind: "EN_VALIDACION" | "ADELANTO" | "DISPONIBLE" | string;
  amount_cop: number;
}

export interface Deposito {
  id: string;
  node_id: string;
  block_id: string | null;
  user_id: string | null;
  lot_id: string | null;
  accepted: boolean;
  polymer: Polimero | null;
  weight_g: number | null;
  tariff_cop_per_kg: number | null;
  zone_multiplier: string | number;
  value_cop: number;
  advance_cop: number;
  rejection_reason: string | null;
  captured_at: string;
}

export interface Lote {
  id: string;
  node_id: string;
  node_code: string;
  block_level: number;
  polymer: Polimero;
  state: EstadoLote;
  seal_code: string | null;
  estimated_weight_g: number | null;
  audited_net_weight_g: number | null;
  purity: string | number | null;
  rejection_reason: string | null;
  opened_at: string | null;
  locked_at: string | null;
  collected_at: string | null;
  audited_at: string | null;
  settled_at: string | null;
  created_at: string;
  deposits?: Pick<Deposito, "id" | "user_id" | "polymer" | "weight_g" | "value_cop" | "advance_cop" | "zone_multiplier" | "captured_at">[];
}

export interface EventoLote {
  id: string;
  from_state: EstadoLote | null;
  to_state: EstadoLote;
  actor_user_id: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

export interface BloqueNodo {
  level: number;
  polymer: Polimero | null;
  fillRatio: number;
  locked: boolean;
}

export interface NodoCercano {
  id: string;
  code: string;
  name: string;
  lat: number;
  lng: number;
  distance_m: number;
  zone_name: string | null;
  zone_kind: string | null;
  multiplier: number | string;
  open_blocks: number;
  total_blocks: number;
  blocks: BloqueNodo[];
}

export interface Nodo {
  id: string;
  code: string;
  name: string;
  status: "PENDING_ACTIVATION" | "ACTIVE" | "MAINTENANCE" | "INACTIVE";
  organization_id: string | null;
  zone_id: string | null;
  zone_name: string | null;
  zone_kind: string | null;
  zone_multiplier: number | string;
  lat: number | null;
  lng: number | null;
  last_seen_at: string | null;
  activated_at: string | null;
  blocks?: { id: string; level: number; polymer: Polimero | null; fill_ratio: number | string; locked: boolean; capacity_g: number; current_lot_id: string | null }[];
}

export interface QrNodo {
  nodeId: string;
  token: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface SesionNodo {
  id: string;
  node_id: string;
  user_id: string;
  opened_at: string;
  expires_at: string;
  closed_at: string | null;
}

export interface Hito {
  days: number;
  name: string;
  badge: string;
  description?: string;
  bonus_cop?: number;
}

export interface Racha {
  userId: string;
  currentDays: number;
  longestDays: number;
  freezesAvailable: number;
  freezesUsed: number;
  currentStartDate: string | null;
  lastActivityDate: string | null;
  displayedDays: number;
  activeToday: boolean;
  atRisk: boolean;
  nextMilestone: Hito | null;
  daysToNextMilestone: number | null;
  achievements: { days: number; name: string; badge: string; achievedAt: string }[];
  bonusCop: number;
}

export interface DiaCalendario {
  day: string;
  deposits: number;
  kg: number;
}

export interface FilaRanking {
  user_id: string;
  full_name: string;
  current_days: number;
  longest_days: number;
  active_today: boolean;
}

export interface Notificacion {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  data: Record<string, unknown> | null;
  created_at: string;
  read_at: string | null;
}

export type TipoMedio = "NEQUI" | "DAVIPLATA" | "CUENTA_BANCARIA" | "BRE_B";

export interface MedioPago {
  id: string;
  type: TipoMedio;
  holder_name: string;
  bank_code: string | null;
  account_type: string | null;
  destination_masked: string;
  active: boolean;
  created_at: string;
}

export interface Retiro {
  id: string;
  amount_cop: number;
  status: "REQUESTED" | "PROCESSING" | "PAID" | "FAILED" | "CANCELLED";
  method_type?: TipoMedio;
  destination_masked?: string;
  failure_reason: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface Verificacion {
  id: string;
  document_type: string;
  document_last4: string;
  full_name: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejection_reason: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface Zona {
  id: string;
  name: string;
  kind: string;
  multiplier: number | string;
  geojson?: unknown;
  area?: unknown;
}

export interface EventoNodo {
  id: number;
  node_id: string;
  block_id: string | null;
  type:
    | "REAR_DOOR_OPENED"
    | "REAR_DOOR_DENIED"
    | "GATE_REJECTED"
    | "BLOCK_SEALED"
    | "BLOCK_EMPTIED"
    | "STATUS_CHANGED"
    | "LOW_BATTERY"
    | "MAINTENANCE_OPENED"
    | "MAINTENANCE_CLOSED";
  payload: Record<string, unknown>;
  created_at: string;
}

export interface ResultadoDeposito {
  replay: boolean;
  deposit: Deposito;
  lotSealed: boolean;
  streak?: { currentDays: number; newAchievements: unknown[] };
  /** Depósito sin cuenta: código del recibo abierto de la garita. */
  receiptCode?: string;
}

export type EstadoOrden = "PENDING" | "ASSIGNED" | "IN_PROGRESS" | "DELIVERED" | "CANCELLED";

export interface Orden {
  id: string;
  status: EstadoOrden;
  channel: "OWN_FLEET" | "OPEN_NETWORK";
  organization_id: string | null;
  driver_user_id: string | null;
  vehicle_id: string | null;
  node_ids: string[];
  created_at: string;
  assigned_at: string | null;
  accepted_at: string | null;
  started_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
}

export interface ParadaRuta {
  id: string;
  seq: number;
  node_id: string;
  node_code: string;
  node_name: string;
  status: "PENDING" | "COLLECTED" | "CANCELLED";
  collected_at: string | null;
  lat: number;
  lng: number;
}

export interface LoteOrden {
  id: string;
  state: EstadoLote;
  seal_code: string | null;
  polymer: Polimero;
  estimated_weight_g: number;
  node_id: string;
  node_code: string;
  lat: number;
  lng: number;
}

export interface DetalleOrden extends Orden {
  stops: ParadaRuta[];
  lots: LoteOrden[];
}

export interface TokenPuerta {
  token: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface Inspeccion {
  id: string;
  lot_id: string;
  inspector_id: string | null;
  kind: "AUDIT" | "REINSPECTION";
  approved: boolean;
  net_weight_g: number | null;
  purity: string | number | null;
  reason: string | null;
  offending_deposit_ids: string[];
  photos: { path: string }[];
  created_at: string;
}

export interface Alerta {
  id: string;
  kind: "LOW_BATTERY" | "LOT_DISPUTED" | "LOT_REJECTED" | "PAYOUT_FAILED" | "KYC_PENDING" | "NODE_MAINTENANCE";
  severity: "INFO" | "WARN" | "CRITICAL";
  node_id: string | null;
  lot_id: string | null;
  user_id: string | null;
  organization_id: string | null;
  message: string;
  payload: Record<string, unknown>;
  created_at: string;
  resolved_at: string | null;
}

export type VerificacionLedger =
  | { ok: true; transactions: number; lastHash: string | null }
  | { ok: false; transactions: number; brokenAt: { seq: number; id: string; problem: string } };

export interface Organizacion {
  id: string;
  name: string;
  nit: string | null;
  price_per_kg_cop: number;
  uses_own_fleet: boolean;
  created_at: string;
}

export interface Vehiculo {
  id: string;
  organization_id: string;
  plate: string;
  kind: "MOTOCARRO" | "FURGON" | "CAMION" | "LANCHA" | "BICICLETA";
  capacity_kg: number;
  driver_user_id: string | null;
  active: boolean;
  created_at: string;
}

export interface Mantenimiento {
  id: string;
  node_id: string;
  kind: "PREVENTIVO" | "CORRECTIVO" | "BATERIA" | "SENSOR" | "LIMPIEZA" | "OTRO";
  status: "OPEN" | "DONE";
  description: string;
  resolution: string | null;
  opened_at: string;
  closed_at: string | null;
}

export interface Cobro {
  id: string;
  node_id: string | null;
  lot_id: string | null;
  kind: "SETUP" | "MONTHLY" | "PER_KG";
  period: string;
  quantity_kg: string | number | null;
  amount_cop: string | number;
  created_at: string;
}

export interface ResumenFacturacion {
  organization: { id: string; name: string; nit: string | null };
  period: string;
  totalCop: number;
  byKind: { kind: Cobro["kind"]; charges: number; amount_cop: string | number; quantity_kg: number }[];
  charges: Cobro[];
}

export interface Certificado {
  id: string;
  organization_id: string;
  period: string;
  verification_code: string;
  total_kg: string | number;
  content_hash: string;
  issued_at: string;
  content?: {
    tipo: string;
    marcoLegal: string[];
    organizacion: { id: string; nombre: string; nit: string | null };
    periodo: string;
    totalKg: number;
    lotes: number;
    kgPorPolimero: Record<string, number>;
    kgPorZona: Record<string, { kind: string; kg: number }>;
    ledgerHash: string | null;
  };
}

export interface CeldaCalor {
  lat: number;
  lng: number;
  deposits: number;
  kg: number;
}

export interface RendimientoZona {
  id: string;
  name: string;
  kind: string;
  multiplier: number | string;
  nodes: number;
  deposits: number;
  kg: number;
  value_cop: number | string;
  kg_per_node: number;
}

export interface NodoPocoUso {
  id: string;
  code: string;
  name: string;
  lat: number;
  lng: number;
  zone_name: string | null;
  deposits: number;
  recommendation: string;
}

/* ------------------------------------------------------------------ recibos, canje y bonos */

export type EleccionRecibo = "CASH" | "VOUCHER";

/** Lo que lleva la persona que está depositando (pantalla de la garita). */
export interface ReciboActual {
  open: boolean;
  nodeId: string;
  code?: string;
  depositsCount: number;
  weightG: number;
  valueCop: number;
  voucherValueCop: number;
  voucherBonusPct?: number;
  lastDepositAt?: string;
}

export interface PuntoCanje {
  id: string;
  name: string;
  address: string;
  hours: string;
  lat: number;
  lng: number;
  distance_m?: number;
}

export interface Comercio {
  id: string;
  name: string;
  kind: "RESTAURANTE" | "CAFE" | "TIENDA" | "OTRO";
  address: string;
  offer: string | null;
  lat: number;
  lng: number;
}

export interface Recibo {
  id: string;
  code: string;
  status: "OPEN" | "ISSUED" | "REDEEMED" | "EXPIRED";
  choice: EleccionRecibo | null;
  nodeCode: string;
  nodeName: string;
  depositsCount: number;
  weightG: number;
  valueCop: number;
  payoutCop: number;
  issuedAt: string | null;
  expiresAt: string | null;
  redeemedAt: string | null;
  redeemable: boolean;
  redemptionPoints?: PuntoCanje[];
}

export interface ResultadoCanje {
  redemption: { id: string; created_at: string };
  cashCop: number;
  voucher: { code: string; valueCop: number; baseCop: number; expiresAt: string } | null;
  receipts: { code: string; choice: EleccionRecibo; valueCop: number }[];
}

export interface Canje {
  id: string;
  receipts: number;
  cash_cop: string | number;
  voucher_cop: string | number;
  voucher_code: string | null;
  created_at: string;
}

export interface Bono {
  id: string;
  code: string;
  status: "ISSUED" | "REDEEMED" | "EXPIRED";
  valueCop: number;
  baseCop: number;
  issuedAt: string;
  expiresAt: string;
  redeemedAt: string | null;
  merchantId: string | null;
  merchantName: string | null;
  redeemable: boolean;
}

export interface BonoFila {
  id: string;
  code: string;
  status: Bono["status"];
  value_cop: string | number;
  base_cop: string | number;
  issued_at: string;
  redeemed_at: string | null;
}
