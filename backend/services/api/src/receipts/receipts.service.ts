import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import {
  formatReceiptCode,
  RECEIPT_IDLE_SECONDS,
  RECEIPT_TTL_DAYS,
  VOUCHER_BONUS_PCT,
  VOUCHER_TTL_DAYS,
  voucherValue,
  type ReceiptChoice,
} from '@plastesoro/contracts';
import { randomBytes } from 'node:crypto';
import { DbService, type Queryable } from '../common/db.service.js';
import { LedgerService } from '../ledger/ledger.service.js';

const POINT_COLS = `id, name, address, hours, active, ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng`;
const MERCHANT_COLS = `id, name, kind, address, offer, active, ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng`;

/**
 * Recibos impresos, canje y bonos.
 *  - La garita acumula los depósitos anónimos en su recibo abierto (uno por garita).
 *  - La persona elige en la pantalla efectivo o bono y la garita imprime (close).
 *  - En el punto de canje el cajero cobra uno o varios recibos: entrega efectivo y/o un bono
 *    que vale VOUCHER_BONUS_PCT % más (lo pone el comercio aliado).
 *  - El comercio valida el bono. Recibos y bonos vencen a los 20 días.
 * Cada paso deja asiento en el ledger y fila en receipt_events (append-only).
 */
@Injectable()
export class ReceiptsService {
  constructor(
    private readonly db: DbService,
    private readonly ledger: LedgerService,
  ) {}

  // ───────────── Garita ─────────────

  /**
   * Recibo abierto de la garita, bloqueado para sumar un depósito. Si el anterior quedó quieto
   * más de RECEIPT_IDLE_SECONDS (la persona se fue sin elegir), se emite solo como efectivo
   * y se abre uno nuevo.
   */
  async openFor(c: Queryable, nodeId: string) {
    for (let intento = 0; intento < 5; intento++) {
      const r = (await c.query(`select * from receipts where node_id = $1 and status = 'OPEN' for update`, [nodeId])).rows[0];
      if (r) {
        const quieto = r.last_deposit_at && Date.now() - new Date(r.last_deposit_at).getTime() > RECEIPT_IDLE_SECONDS * 1000;
        if (!quieto) return r;
        await this.issue(c, r, 'CASH', true);
      }
      const nuevo = await c.query(
        `insert into receipts (code, node_id) values ($1, $2) on conflict do nothing returning *`,
        [formatReceiptCode('R', randomBytes(8)), nodeId],
      );
      if (nuevo.rows[0]) return nuevo.rows[0];
    }
    throw new ConflictException('No se pudo abrir el recibo de la garita; intenta de nuevo');
  }

  /** Suma un depósito aceptado al recibo y deja su valor por pagar en el ledger. */
  async addDeposit(c: Queryable, p: { receiptId: string; depositId: string; lotId: string; weightG: number; value: number }) {
    await c.query(
      `update receipts set deposits_count = deposits_count + 1, weight_g = weight_g + $2, value_cop = value_cop + $3,
              last_deposit_at = now() where id = $1`,
      [p.receiptId, p.weightG, p.value],
    );
    await this.ledger.receiptHold(c, { depositId: p.depositId, lotId: p.lotId, value: p.value });
  }

  /** Lo que la pantalla de la garita muestra mientras la persona deposita. */
  async current(nodeId: string) {
    const r = await this.db.one(`select * from receipts where node_id = $1 and status = 'OPEN'`, [nodeId]);
    if (!r || r.deposits_count === 0) return { open: false, nodeId, depositsCount: 0, weightG: 0, valueCop: 0, voucherValueCop: 0 };
    return {
      open: true,
      nodeId,
      code: r.code,
      depositsCount: r.deposits_count,
      weightG: Number(r.weight_g),
      valueCop: Number(r.value_cop),
      voucherValueCop: voucherValue(Number(r.value_cop)),
      voucherBonusPct: VOUCHER_BONUS_PCT,
      lastDepositAt: r.last_deposit_at,
    };
  }

  /** La persona eligió en la pantalla: se emite el recibo y se devuelve lo que se imprime. */
  async close(nodeId: string, choice: ReceiptChoice) {
    const r = await this.db.tx(async (c) => {
      const open = (await c.query(`select * from receipts where node_id = $1 and status = 'OPEN' for update`, [nodeId])).rows[0];
      if (!open || open.deposits_count === 0) throw new UnprocessableEntityException('No hay depósitos para imprimir un recibo');
      return this.issue(c, open, choice, false);
    });
    return this.printable(r.id);
  }

  private async issue(c: Queryable, r: any, choice: ReceiptChoice, auto: boolean) {
    const out = (
      await c.query(
        `update receipts set status = 'ISSUED', choice = $2, issued_at = now(), expires_at = now() + make_interval(days => $3)
          where id = $1 returning *`,
        [r.id, choice, RECEIPT_TTL_DAYS],
      )
    ).rows[0];
    await c.query(`insert into receipt_events (receipt_id, type, payload) values ($1, 'ISSUED', $2)`, [
      r.id,
      JSON.stringify({ choice, auto, valueCop: Number(r.value_cop), weightG: Number(r.weight_g) }),
    ]);
    return out;
  }

  /** Datos del recibo para imprimir: código, kg, valor, vencimiento y dónde cobrar. */
  async printable(receiptId: string) {
    const r = await this.db.one(
      `select r.*, n.code as node_code, n.name as node_name, ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng
         from receipts r join nodes n on n.id = r.node_id where r.id = $1`,
      [receiptId],
    );
    if (!r) throw new NotFoundException('Recibo no encontrado');
    const puntos = await this.db.query(
      `select ${POINT_COLS}, ST_Distance(location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography)::float8 as distance_m
         from redemption_points where active order by distance_m limit 3`,
      [r.lat, r.lng],
    );
    return { ...this.view(r), redemptionPoints: puntos };
  }

  // ───────────── Consulta ─────────────

  /** Estado de un recibo por código (lo usa el cajero y la página pública /recibo/[código]). */
  async byCode(code: string) {
    await this.expireDue(code);
    const r = await this.db.one(
      `select r.*, n.code as node_code, n.name as node_name from receipts r join nodes n on n.id = r.node_id where r.code = $1`,
      [code],
    );
    if (!r) throw new NotFoundException('No existe un recibo con ese código');
    return this.view(r);
  }

  private view(r: any) {
    const value = Number(r.value_cop);
    return {
      id: r.id,
      code: r.code,
      status: r.status,
      choice: r.choice,
      nodeCode: r.node_code,
      nodeName: r.node_name,
      depositsCount: r.deposits_count,
      weightG: Number(r.weight_g),
      valueCop: value,
      // Lo que se recibe: efectivo = valor; bono = valor + VOUCHER_BONUS_PCT %.
      payoutCop: r.choice === 'VOUCHER' ? voucherValue(value) : value,
      issuedAt: r.issued_at,
      expiresAt: r.expires_at,
      redeemedAt: r.redeemed_at,
      redeemable: r.status === 'ISSUED',
    };
  }

  list(f: { nodeId?: string; status?: string; limit?: number }) {
    return this.db.query(
      `select r.*, n.code as node_code from receipts r join nodes n on n.id = r.node_id
        where ($1::uuid is null or r.node_id = $1) and ($2::text is null or r.status = $2)
        order by coalesce(r.issued_at, r.opened_at) desc limit $3`,
      [f.nodeId ?? null, f.status ?? null, f.limit ?? 100],
    );
  }

  // ───────────── Punto de canje ─────────────

  /**
   * Cobra uno o varios recibos en una sola atención. Los de efectivo se pagan en caja; los de
   * bono se juntan en un solo bono. Todo o nada: si un código no sirve, no se cobra ninguno.
   */
  async redeem(p: { codes: string[]; cashierId: string | null; pointId: string | null }) {
    const codes = [...new Set(p.codes.map((x) => x.trim().toUpperCase()))];
    for (const code of codes) await this.expireDue(code);
    return this.db.tx(async (c) => {
      const rows = (await c.query(`select * from receipts where code = any($1::text[]) order by code for update`, [codes])).rows;
      const faltan = codes.filter((x) => !rows.some((r: any) => r.code === x));
      if (faltan.length) throw new NotFoundException({ message: `No existe: ${faltan.join(', ')}`, codes: faltan });
      const malos = rows.filter((r: any) => r.status !== 'ISSUED');
      if (malos.length) {
        const motivo = (s: string) => (s === 'REDEEMED' ? 'ya cobrado' : s === 'EXPIRED' ? 'vencido' : 'sin imprimir');
        throw new ConflictException({
          message: `No se puede cobrar: ${malos.map((r: any) => `${r.code} (${motivo(r.status)})`).join(', ')}`,
          codes: malos.map((r: any) => r.code),
        });
      }

      const efectivo = rows.filter((r: any) => r.choice === 'CASH').reduce((s: number, r: any) => s + Number(r.value_cop), 0);
      const base = rows.filter((r: any) => r.choice === 'VOUCHER').reduce((s: number, r: any) => s + Number(r.value_cop), 0);
      const bonoValor = base > 0 ? voucherValue(base) : 0;

      const red = (
        await c.query(
          `insert into redemptions (point_id, cashier_id, receipts, cash_cop, voucher_cop) values ($1, $2, $3, $4, $5) returning *`,
          [p.pointId, p.cashierId, rows.length, efectivo, bonoValor],
        )
      ).rows[0];

      for (const r of rows) {
        await c.query(`update receipts set status = 'REDEEMED', redeemed_at = now(), redemption_id = $2 where id = $1`, [r.id, red.id]);
        await this.ledger.receiptRedeemed(c, { receiptId: r.id, value: Number(r.value_cop), toVoucher: r.choice === 'VOUCHER' });
        await c.query(`insert into receipt_events (receipt_id, type, actor_user_id, payload) values ($1, 'REDEEMED', $2, $3)`, [
          r.id,
          p.cashierId,
          JSON.stringify({ redemptionId: red.id, choice: r.choice, valueCop: Number(r.value_cop) }),
        ]);
      }

      let voucher = null;
      if (base > 0) {
        voucher = (
          await c.query(
            `insert into vouchers (code, redemption_id, base_cop, value_cop, expires_at)
             values ($1, $2, $3, $4, now() + make_interval(days => $5)) returning *`,
            [formatReceiptCode('B', randomBytes(8)), red.id, base, bonoValor, VOUCHER_TTL_DAYS],
          )
        ).rows[0];
        await c.query(`insert into receipt_events (voucher_id, type, actor_user_id, payload) values ($1, 'VOUCHER_ISSUED', $2, $3)`, [
          voucher.id,
          p.cashierId,
          JSON.stringify({ redemptionId: red.id, baseCop: base, valueCop: bonoValor }),
        ]);
      }
      return {
        redemption: red,
        cashCop: efectivo,
        voucher: voucher && { code: voucher.code, valueCop: Number(voucher.value_cop), baseCop: base, expiresAt: voucher.expires_at },
        receipts: rows.map((r: any) => ({ code: r.code, choice: r.choice, valueCop: Number(r.value_cop) })),
      };
    });
  }

  /** Canjes de un cajero (por defecto, los de hoy en hora de Colombia). */
  redemptions(f: { cashierId?: string | null; pointId?: string | null; today?: boolean; limit?: number }) {
    return this.db.query(
      `select r.*, v.code as voucher_code from redemptions r left join vouchers v on v.redemption_id = r.id
        where ($1::uuid is null or r.cashier_id = $1) and ($2::uuid is null or r.point_id = $2)
          and (not $3 or (r.created_at at time zone 'America/Bogota')::date = (now() at time zone 'America/Bogota')::date)
        order by r.created_at desc limit $4`,
      [f.cashierId ?? null, f.pointId ?? null, f.today ?? false, f.limit ?? 100],
    );
  }

  // ───────────── Comercio aliado ─────────────

  async voucherByCode(code: string) {
    await this.expireDue(code);
    const v = await this.db.one(
      `select v.*, m.name as merchant_name from vouchers v left join merchants m on m.id = v.merchant_id where v.code = $1`,
      [code],
    );
    if (!v) throw new NotFoundException('No existe un bono con ese código');
    return this.voucherView(v);
  }

  private voucherView(v: any) {
    return {
      id: v.id,
      code: v.code,
      status: v.status,
      valueCop: Number(v.value_cop),
      baseCop: Number(v.base_cop),
      issuedAt: v.issued_at,
      expiresAt: v.expires_at,
      redeemedAt: v.redeemed_at,
      merchantId: v.merchant_id,
      merchantName: v.merchant_name ?? null,
      redeemable: v.status === 'ISSUED',
    };
  }

  /** El comercio recibe el bono: queda usado y la plataforma le debe el valor base. */
  async redeemVoucher(p: { code: string; merchantId: string; actorUserId: string | null }) {
    await this.expireDue(p.code);
    return this.db.tx(async (c) => {
      const m = (await c.query(`select id, active from merchants where id = $1`, [p.merchantId])).rows[0];
      if (!m) throw new NotFoundException('Comercio no encontrado');
      if (!m.active) throw new ConflictException('El comercio no está activo');
      const v = (await c.query(`select * from vouchers where code = $1 for update`, [p.code])).rows[0];
      if (!v) throw new NotFoundException('No existe un bono con ese código');
      if (v.status !== 'ISSUED') throw new ConflictException(v.status === 'REDEEMED' ? 'Este bono ya se usó' : 'Este bono está vencido');
      const out = (
        await c.query(
          `update vouchers set status = 'REDEEMED', redeemed_at = now(), merchant_id = $2, redeemed_by = $3 where id = $1 returning *`,
          [v.id, p.merchantId, p.actorUserId],
        )
      ).rows[0];
      await this.ledger.voucherRedeemed(c, { voucherId: v.id, base: Number(v.base_cop) });
      await c.query(`insert into receipt_events (voucher_id, type, actor_user_id, payload) values ($1, 'VOUCHER_REDEEMED', $2, $3)`, [
        v.id,
        p.actorUserId,
        JSON.stringify({ merchantId: p.merchantId, valueCop: Number(v.value_cop) }),
      ]);
      return this.voucherView(out);
    });
  }

  vouchers(f: { merchantId?: string | null; limit?: number }) {
    return this.db.query(
      `select * from vouchers where ($1::uuid is null or merchant_id = $1) order by coalesce(redeemed_at, issued_at) desc limit $2`,
      [f.merchantId ?? null, f.limit ?? 100],
    );
  }

  // ───────────── Vencimiento ─────────────

  /** Vence los recibos y bonos cuya fecha pasó (o solo el del código dado). */
  async expireDue(code?: string) {
    return this.db.tx(async (c) => {
      const rs = (
        await c.query(
          `select * from receipts where status = 'ISSUED' and expires_at < now() and ($1::text is null or code = $1) for update skip locked`,
          [code ?? null],
        )
      ).rows;
      for (const r of rs) {
        await c.query(`update receipts set status = 'EXPIRED' where id = $1`, [r.id]);
        await this.ledger.receiptExpired(c, { receiptId: r.id, value: Number(r.value_cop) });
        await c.query(`insert into receipt_events (receipt_id, type) values ($1, 'EXPIRED')`, [r.id]);
      }
      const vs = (
        await c.query(
          `select * from vouchers where status = 'ISSUED' and expires_at < now() and ($1::text is null or code = $1) for update skip locked`,
          [code ?? null],
        )
      ).rows;
      for (const v of vs) {
        await c.query(`update vouchers set status = 'EXPIRED' where id = $1`, [v.id]);
        await this.ledger.voucherExpired(c, { voucherId: v.id, base: Number(v.base_cop) });
        await c.query(`insert into receipt_events (voucher_id, type) values ($1, 'VOUCHER_EXPIRED')`, [v.id]);
      }
      return { receipts: rs.length, vouchers: vs.length };
    });
  }

  // ───────────── Mapa ─────────────

  points() {
    return this.db.query(`select ${POINT_COLS} from redemption_points where active order by name`);
  }

  merchants() {
    return this.db.query(`select ${MERCHANT_COLS} from merchants where active order by name`);
  }

  /** Punto o comercio del usuario que actúa (cajero → su punto; comercio → su local). */
  async staffOf(userId: string | null) {
    if (!userId) return { redemptionPointId: null, merchantId: null };
    const u = await this.db.one(`select redemption_point_id, merchant_id from users where id = $1`, [userId]);
    return { redemptionPointId: u?.redemption_point_id ?? null, merchantId: u?.merchant_id ?? null };
  }
}
