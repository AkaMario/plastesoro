import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { LedgerAccountKind, LedgerEntryType } from '@plastesoro/contracts';
import { DbService, type Queryable } from '../common/db.service.js';

export type OwnerType = 'USER' | 'ORG' | 'PLATFORM';
export interface Posting {
  ownerType: OwnerType;
  ownerId: string | null;
  kind: LedgerAccountKind;
  amount: number;
}
export interface TxMeta {
  type: LedgerEntryType;
  idempotencyKey: string;
  lotId?: string | null;
  depositId?: string | null;
  description?: string;
}
export interface PostResult {
  id: string;
  created: boolean;
}

const LEDGER_LOCK = 'plastesoro:ledger';
const user = (id: string, kind: LedgerAccountKind, amount: number): Posting => ({ ownerType: 'USER', ownerId: id, kind, amount });
const platform = (kind: LedgerAccountKind, amount: number): Posting => ({ ownerType: 'PLATFORM', ownerId: null, kind, amount });
const org = (id: string, kind: LedgerAccountKind, amount: number): Posting => ({ ownerType: 'ORG', ownerId: id, kind, amount });

/** Hash encadenado de un asiento: cualquier cambio en el historial rompe la cadena. */
export function computeLedgerHash(
  prevHash: string | null,
  t: { id: string; type: string; idempotencyKey: string; lotId: string | null; depositId: string | null; createdAt: Date },
  postings: { accountId: string; amount: number }[],
): string {
  const lines = [...postings]
    .sort((a, b) => (a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : a.amount - b.amount))
    .map((p) => `${p.accountId}:${p.amount}`)
    .join(',');
  const canonical = [prevHash ?? 'GENESIS', t.id, t.type, t.idempotencyKey, t.lotId ?? '', t.depositId ?? '', t.createdAt.toISOString(), lines].join('|');
  return createHash('sha256').update(canonical).digest('hex');
}

export interface UserLotShare {
  userId: string;
  hold: number;
  advance: number;
}

@Injectable()
export class LedgerService {
  constructor(private readonly db: DbService) {}

  /**
   * Registra un asiento de partida doble. Serializa con pg_advisory_xact_lock para que la
   * cadena de hashes sea lineal. build() corre dentro del candado (útil para leer saldos).
   * Idempotente por idempotencyKey. Devuelve null si no hay nada que asentar (montos en cero).
   */
  async post(c: Queryable, meta: TxMeta, build: () => Promise<Posting[]> | Posting[]): Promise<PostResult | null> {
    await c.query('select pg_advisory_xact_lock(hashtext($1))', [LEDGER_LOCK]);
    const prev = await c.query('select id from ledger_transactions where idempotency_key = $1', [meta.idempotencyKey]);
    if (prev.rows.length) return { id: prev.rows[0].id, created: false };

    // Une líneas de la misma cuenta y descarta ceros.
    const merged = new Map<string, Posting>();
    for (const p of await build()) {
      if (!Number.isSafeInteger(p.amount)) throw new Error(`Monto no entero en el ledger: ${p.amount}`);
      const k = `${p.ownerType}|${p.ownerId ?? ''}|${p.kind}`;
      const m = merged.get(k);
      if (m) m.amount += p.amount;
      else merged.set(k, { ...p });
    }
    const postings = [...merged.values()].filter((p) => p.amount !== 0);
    if (postings.length === 0) return null;
    const sum = postings.reduce((s, p) => s + p.amount, 0);
    if (sum !== 0) throw new Error(`Asiento ${meta.type} descuadrado (${sum} COP)`);

    const lines: { accountId: string; amount: number }[] = [];
    for (const p of postings) lines.push({ accountId: await this.accountId(c, p.ownerType, p.ownerId, p.kind), amount: p.amount });

    const last = await c.query('select hash from ledger_transactions order by seq desc limit 1');
    const prevHash: string | null = last.rows[0]?.hash ?? null;
    const id = randomUUID();
    const createdAt = new Date();
    const t = { id, type: meta.type, idempotencyKey: meta.idempotencyKey, lotId: meta.lotId ?? null, depositId: meta.depositId ?? null, createdAt };
    const hash = computeLedgerHash(prevHash, t, lines);

    await c.query(
      `insert into ledger_transactions (id, type, lot_id, deposit_id, idempotency_key, description, prev_hash, hash, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, meta.type, t.lotId, t.depositId, meta.idempotencyKey, meta.description ?? null, prevHash, hash, createdAt],
    );
    await c.query(
      `insert into ledger_postings (transaction_id, account_id, amount_cop)
       select $1, a, m from unnest($2::uuid[], $3::bigint[]) as x(a, m)`,
      [id, lines.map((l) => l.accountId), lines.map((l) => l.amount)],
    );
    return { id, created: true };
  }

  async accountId(c: Queryable, ownerType: OwnerType, ownerId: string | null, kind: LedgerAccountKind): Promise<string> {
    await c.query(
      `insert into accounts (owner_type, owner_id, kind) values ($1, $2, $3)
       on conflict (owner_type, owner_id, kind) do nothing`,
      [ownerType, ownerId, kind],
    );
    const r = await c.query(
      `select id from accounts where owner_type = $1 and owner_id is not distinct from $2 and kind = $3`,
      [ownerType, ownerId, kind],
    );
    return r.rows[0].id;
  }

  async balances(c: Queryable, ownerType: OwnerType, ownerId: string | null): Promise<Record<string, number>> {
    const r = await c.query(
      `select kind, balance_cop from account_balances where owner_type = $1 and owner_id is not distinct from $2`,
      [ownerType, ownerId],
    );
    const out: Record<string, number> = {};
    for (const row of r.rows) out[row.kind] = Number(row.balance_cop);
    return out;
  }

  // ───────────── Operaciones de negocio ─────────────

  /** HOLD al aceptar un depósito: el valor queda EN_VALIDACION, fondeado por escrow. */
  hold(c: Queryable, d: { id: string; userId: string; lotId: string; value: number }) {
    return this.post(c, { type: 'HOLD', idempotencyKey: `HOLD:deposit:${d.id}`, lotId: d.lotId, depositId: d.id }, () => [
      platform('ESCROW_FONDEO', -d.value),
      user(d.userId, 'EN_VALIDACION', d.value),
    ]);
  }

  /** ADVANCE: parte del valor retenido pasa a ADELANTO (retirable) para usuarios de confianza. */
  advance(c: Queryable, d: { id: string; userId: string; lotId: string; amount: number }) {
    return this.post(c, { type: 'ADVANCE', idempotencyKey: `ADVANCE:deposit:${d.id}`, lotId: d.lotId, depositId: d.id }, () => [
      user(d.userId, 'EN_VALIDACION', -d.amount),
      user(d.userId, 'ADELANTO', d.amount),
    ]);
  }

  // ───────────── Recibos y bonos ─────────────

  /** RECEIPT_HOLD: depósito anónimo; su valor queda por pagar en el recibo, fondeado por escrow. */
  receiptHold(c: Queryable, d: { depositId: string; lotId: string; value: number }) {
    return this.post(c, { type: 'RECEIPT_HOLD', idempotencyKey: `RECEIPT_HOLD:deposit:${d.depositId}`, lotId: d.lotId, depositId: d.depositId }, () => [
      platform('ESCROW_FONDEO', -d.value),
      platform('RECIBOS_POR_PAGAR', d.value),
    ]);
  }

  /** RECEIPT_REDEEMED: el recibo se cobra; sale en efectivo o pasa a bono por redimir. */
  receiptRedeemed(c: Queryable, p: { receiptId: string; value: number; toVoucher: boolean }) {
    return this.post(c, { type: 'RECEIPT_REDEEMED', idempotencyKey: `RECEIPT_REDEEMED:${p.receiptId}`, description: p.toVoucher ? 'Recibo canjeado por bono' : 'Recibo pagado en efectivo' }, () => [
      platform('RECIBOS_POR_PAGAR', -p.value),
      platform(p.toVoucher ? 'BONOS_POR_REDIMIR' : 'PAGOS_SALIENTES', p.value),
    ]);
  }

  /** VOUCHER_REDEEMED: el comercio aceptó el bono; la plataforma le paga el valor base. */
  voucherRedeemed(c: Queryable, p: { voucherId: string; base: number }) {
    return this.post(c, { type: 'VOUCHER_REDEEMED', idempotencyKey: `VOUCHER_REDEEMED:${p.voucherId}`, description: 'Bono usado en comercio aliado' }, () => [
      platform('BONOS_POR_REDIMIR', -p.base),
      platform('PAGOS_SALIENTES', p.base),
    ]);
  }

  /** RECEIPT_EXPIRED: pasaron 20 días sin cobrar; el valor vuelve a la plataforma. */
  receiptExpired(c: Queryable, p: { receiptId: string; value: number }) {
    return this.post(c, { type: 'RECEIPT_EXPIRED', idempotencyKey: `RECEIPT_EXPIRED:${p.receiptId}`, description: 'Recibo vencido' }, () => [
      platform('RECIBOS_POR_PAGAR', -p.value),
      platform('INGRESOS', p.value),
    ]);
  }

  voucherExpired(c: Queryable, p: { voucherId: string; base: number }) {
    return this.post(c, { type: 'VOUCHER_EXPIRED', idempotencyKey: `VOUCHER_EXPIRED:${p.voucherId}`, description: 'Bono vencido' }, () => [
      platform('BONOS_POR_REDIMIR', -p.base),
      platform('INGRESOS', p.base),
    ]);
  }

  /**
   * RELEASE (split payment atómico al aprobar en Punto 2).
   * Por usuario: EN_VALIDACION −(h−a), ADELANTO −a, DISPONIBLE +f con f = h·ratio.
   * ESCROW_FONDEO +Σh, driver DISPONIBLE +fee, org POR_COBRAR −cargo, INGRESOS = resto.
   */
  release(
    c: Queryable,
    p: { lotId: string; shares: UserLotShare[]; ratio: number; driverId: string | null; driverFee: number; orgId: string; orgCharge: number; receiptHold?: number },
  ) {
    return this.post(c, { type: 'RELEASE', idempotencyKey: `RELEASE:lot:${p.lotId}`, lotId: p.lotId, description: 'Split payment' }, () => {
      const lines: Posting[] = [];
      let totalHold = 0;
      for (const s of p.shares) {
        const f = Math.round(s.hold * p.ratio);
        totalHold += s.hold;
        lines.push(user(s.userId, 'EN_VALIDACION', -(s.hold - s.advance)), user(s.userId, 'ADELANTO', -s.advance), user(s.userId, 'DISPONIBLE', f));
      }
      // Los depósitos con recibo ya se deben a quien tiene el recibo: el escrow se repone y el costo sale de INGRESOS.
      lines.push(platform('ESCROW_FONDEO', totalHold + (p.receiptHold ?? 0)));
      if (p.driverId && p.driverFee > 0) lines.push(user(p.driverId, 'DISPONIBLE', p.driverFee));
      lines.push(org(p.orgId, 'POR_COBRAR', -p.orgCharge));
      const rest = -lines.reduce((s, l) => s + l.amount, 0);
      lines.push(platform('INGRESOS', rest));
      return lines;
    });
  }

  /** REVERSAL al rechazar: se devuelve el escrow; el ADELANTO puede quedar negativo (deuda). */
  reversal(c: Queryable, p: { lotId: string; shares: UserLotShare[]; receiptHold?: number }) {
    return this.post(c, { type: 'REVERSAL', idempotencyKey: `REVERSAL:lot:${p.lotId}`, lotId: p.lotId, description: 'Lote rechazado' }, () => {
      const lines: Posting[] = [];
      let totalHold = 0;
      for (const s of p.shares) {
        totalHold += s.hold;
        lines.push(user(s.userId, 'EN_VALIDACION', -(s.hold - s.advance)), user(s.userId, 'ADELANTO', -s.advance));
      }
      lines.push(platform('ESCROW_FONDEO', totalHold));
      // Los recibos de un lote rechazado se pagan igual (son anónimos): la pérdida la asume la plataforma.
      if (p.receiptHold) lines.push(platform('ESCROW_FONDEO', p.receiptHold), platform('INGRESOS', -p.receiptHold));
      return lines;
    });
  }

  /**
   * PAYOUT (solicitud de retiro): sale primero del ADELANTO positivo y luego de DISPONIBLE, y
   * queda en PAGOS_EN_TRANSITO hasta que el proveedor confirme. Lanza 422 si no alcanza.
   */
  async payoutRequest(c: Queryable, p: { payoutId: string; userId: string; amount: number }) {
    let split = { fromAdvance: 0, fromAvailable: 0 };
    const r = await this.post(c, { type: 'PAYOUT', idempotencyKey: `PAYOUT:request:${p.payoutId}`, description: 'Retiro solicitado' }, async () => {
      const b = await this.balances(c, 'USER', p.userId);
      const adel = b.ADELANTO ?? 0;
      const disp = b.DISPONIBLE ?? 0;
      if (p.amount > disp + adel) {
        throw new UnprocessableEntityException({ message: 'Saldo retirable insuficiente', withdrawableCop: Math.max(0, disp + adel) });
      }
      const fromAdvance = Math.min(p.amount, Math.max(adel, 0));
      split = { fromAdvance, fromAvailable: p.amount - fromAdvance };
      return [user(p.userId, 'ADELANTO', -fromAdvance), user(p.userId, 'DISPONIBLE', -split.fromAvailable), platform('PAGOS_EN_TRANSITO', p.amount)];
    });
    if (!r) throw new Error('Asiento de retiro vacío');
    return { transactionId: r.id, ...split };
  }

  /** PAYOUT_SETTLED: el proveedor confirmó el pago; sale de tránsito a PAGOS_SALIENTES. */
  payoutSettled(c: Queryable, p: { payoutId: string; amount: number }) {
    return this.post(c, { type: 'PAYOUT_SETTLED', idempotencyKey: `PAYOUT_SETTLED:${p.payoutId}`, description: 'Retiro pagado' }, () => [
      platform('PAGOS_EN_TRANSITO', -p.amount),
      platform('PAGOS_SALIENTES', p.amount),
    ]);
  }

  /** PAYOUT_REVERSAL: el pago falló o se canceló; el dinero vuelve a las mismas cuentas del usuario. */
  payoutReversal(c: Queryable, p: { payoutId: string; userId: string; fromAdvance: number; fromAvailable: number }) {
    return this.post(c, { type: 'PAYOUT_REVERSAL', idempotencyKey: `PAYOUT_REVERSAL:${p.payoutId}`, description: 'Retiro reversado' }, () => [
      platform('PAGOS_EN_TRANSITO', -(p.fromAdvance + p.fromAvailable)),
      user(p.userId, 'ADELANTO', p.fromAdvance),
      user(p.userId, 'DISPONIBLE', p.fromAvailable),
    ]);
  }

  async wallet(userId: string) {
    const b = await this.balances(this.db.pool, 'USER', userId);
    const enValidacion = b.EN_VALIDACION ?? 0;
    const adelanto = b.ADELANTO ?? 0;
    const disponible = b.DISPONIBLE ?? 0;
    const inFlight = await this.db.one(
      `select coalesce(sum(amount_cop), 0)::bigint as total from payout_requests where user_id = $1 and status in ('REQUESTED','PROCESSING')`,
      [userId],
    );
    return {
      userId,
      enValidacionCop: enValidacion,
      adelantoCop: adelanto,
      disponibleCop: disponible,
      retirableCop: Math.max(0, disponible + adelanto),
      deudaCop: disponible + adelanto < 0 ? -(disponible + adelanto) : 0,
      retirosEnCursoCop: Number(inFlight?.total ?? 0),
    };
  }

  userLedger(userId: string, limit = 100) {
    return this.db.query(
      `select t.id as transaction_id, t.seq, t.type, t.lot_id, t.deposit_id, t.description, t.created_at,
              a.kind as account_kind, p.amount_cop
         from ledger_postings p
         join accounts a on a.id = p.account_id
         join ledger_transactions t on t.id = p.transaction_id
        where a.owner_type = 'USER' and a.owner_id = $1
        order by t.seq desc, a.kind
        limit $2`,
      [userId, limit],
    );
  }

  /** Recalcula toda la cadena de hashes y la partida doble de cada asiento. */
  async verify() {
    const rows = await this.db.query(
      `select t.id, t.seq, t.type, t.lot_id, t.deposit_id, t.idempotency_key, t.prev_hash, t.hash, t.created_at,
              coalesce(json_agg(json_build_object('accountId', p.account_id, 'amount', p.amount_cop)) filter (where p.id is not null), '[]') as postings
         from ledger_transactions t
         left join ledger_postings p on p.transaction_id = t.id
        group by t.id
        order by t.seq`,
    );
    let prev: string | null = null;
    for (const r of rows) {
      const postings = (r.postings as { accountId: string; amount: number }[]).map((p) => ({ accountId: p.accountId, amount: Number(p.amount) }));
      const problem =
        r.prev_hash !== prev
          ? 'prev_hash no coincide con el asiento anterior'
          : postings.reduce((s, p) => s + p.amount, 0) !== 0
            ? 'asiento descuadrado'
            : computeLedgerHash(prev, { id: r.id, type: r.type, idempotencyKey: r.idempotency_key, lotId: r.lot_id, depositId: r.deposit_id, createdAt: r.created_at }, postings) !== r.hash
              ? 'hash recalculado distinto'
              : null;
      if (problem) return { ok: false, transactions: rows.length, brokenAt: { seq: Number(r.seq), id: r.id, problem } };
      prev = r.hash;
    }
    return { ok: true, transactions: rows.length, lastHash: prev };
  }
}
