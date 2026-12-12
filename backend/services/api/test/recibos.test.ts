import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { deposit, expectStatus, scenario, startApi, type Api, type Scenario } from './helpers.js';

let api: Api;
let s: Scenario;
let merchantId: string;
before(async () => {
  api = await startApi();
  s = await scenario(api, { capacityG: 50000 });
  const m = await api.pool.query(
    `insert into merchants (name, address, location) values ($1, 'Prueba', ST_SetSRID(ST_MakePoint(-75.5, 10.4), 4326)::geography) returning id`,
    [`Comercio ${randomUUID().slice(0, 6)}`],
  );
  merchantId = m.rows[0].id;
});
after(async () => api?.close());

const platformBalance = async (kind: string) =>
  Number((await api.pool.query(`select coalesce(sum(balance_cop), 0)::bigint as b from account_balances where owner_type = 'PLATFORM' and kind = $1`, [kind])).rows[0].b);

test('recibo: depósitos sin cuenta → la persona elige efectivo o bono → canje → bono en comercio', async () => {
  const { node } = s;
  const porPagar0 = await platformBalance('RECIBOS_POR_PAGAR');

  // Persona 1: dos depósitos sin usuario ni QR van al recibo abierto de la garita.
  const d1 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { weightGrams: 2000 })), 201, 'd1');
  assert.equal(d1.deposit.user_id, null);
  assert.ok(d1.deposit.receipt_id, 'el depósito queda en el recibo');
  assert.equal(Number(d1.deposit.advance_cop), 0);
  const d2 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { weightGrams: 1000, polymer: 'HDPE' })), 201, 'd2');
  assert.equal(d2.deposit.receipt_id, d1.deposit.receipt_id);
  assert.equal(d2.receiptCode, d1.receiptCode);

  const actual = expectStatus(await api.call('GET', `/nodes/${node.id}/receipt`), 200, 'en pantalla');
  assert.equal(actual.open, true);
  assert.equal(actual.depositsCount, 2);
  assert.equal(actual.weightG, 3000);
  const valor1 = Number(d1.deposit.value_cop) + Number(d2.deposit.value_cop);
  assert.equal(actual.valueCop, valor1);
  assert.equal(actual.voucherValueCop, Math.round(valor1 * 1.2));
  assert.equal(await platformBalance('RECIBOS_POR_PAGAR'), porPagar0 + valor1, 'el valor queda por pagar en el ledger');

  // Elige efectivo: se emite y se imprime.
  const r1 = expectStatus(await api.call('POST', `/nodes/${node.id}/receipt/close`, { choice: 'CASH' }), 201, 'imprimir 1');
  assert.match(r1.code, /^R-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  assert.equal(r1.status, 'ISSUED');
  assert.equal(r1.payoutCop, valor1);
  const dias = (new Date(r1.expiresAt).getTime() - Date.now()) / 86_400_000;
  assert.ok(dias > 19.9 && dias <= 20, 'vence a los 20 días');
  expectStatus(await api.call('POST', `/nodes/${node.id}/receipt/close`, { choice: 'CASH' }), 422, 'sin depósitos no hay recibo');

  // Persona 2: un depósito y elige bono.
  const d3 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { weightGrams: 1500 })), 201, 'd3');
  assert.notEqual(d3.deposit.receipt_id, d1.deposit.receipt_id, 'cada persona tiene su recibo');
  const r2 = expectStatus(await api.call('POST', `/nodes/${node.id}/receipt/close`, { choice: 'VOUCHER' }), 201, 'imprimir 2');
  const valor2 = Number(d3.deposit.value_cop);
  assert.equal(r2.payoutCop, Math.round(valor2 * 1.2));

  // Consulta pública.
  const pub = expectStatus(await api.call('GET', `/receipts/${r1.code.toLowerCase()}`), 200, 'consulta');
  assert.equal(pub.redeemable, true);
  expectStatus(await api.call('GET', '/receipts/R-XXXX-0000'), 400, 'código mal formado');

  // Canje: los dos recibos en una atención.
  const canje = expectStatus(await api.call('POST', '/receipts/redeem', { codes: [r1.code, r2.code] }), 201, 'canje');
  assert.equal(canje.cashCop, valor1);
  assert.equal(canje.voucher.baseCop, valor2);
  assert.equal(canje.voucher.valueCop, Math.round(valor2 * 1.2));
  assert.match(canje.voucher.code, /^B-/);
  const repetido = await api.call('POST', '/receipts/redeem', { codes: [r1.code] });
  expectStatus(repetido, 409, 'no se cobra dos veces');
  assert.match(repetido.body.message, /ya cobrado/);
  expectStatus(await api.call('POST', '/receipts/redeem', { codes: ['R-2222-2222'] }), 404, 'código inexistente');
  assert.equal(await platformBalance('RECIBOS_POR_PAGAR'), porPagar0, 'ya no se debe nada por esos recibos');

  // El comercio aliado recibe el bono una sola vez.
  const bono = expectStatus(await api.call('POST', `/vouchers/${canje.voucher.code}/redeem`, { merchantId }), 201, 'bono');
  assert.equal(bono.status, 'REDEEMED');
  assert.equal(bono.merchantId, merchantId);
  expectStatus(await api.call('POST', `/vouchers/${canje.voucher.code}/redeem`, { merchantId }), 409, 'bono usado');

  // Bitácora y ledger íntegro.
  const ev = await api.pool.query(`select type from receipt_events where receipt_id = $1 order by id`, [r1.id]);
  assert.deepEqual(ev.rows.map((x) => x.type), ['ISSUED', 'REDEEMED']);
  const v = expectStatus(await api.call('GET', '/ledger/verify'), 200, 'ledger');
  assert.equal(v.ok, true);
});

test('recibo vencido: no se cobra y su valor vuelve a la plataforma', async () => {
  const { node } = s;
  expectStatus(await api.call('POST', '/deposits', deposit(node.id, { weightGrams: 800 })), 201, 'd');
  const r = expectStatus(await api.call('POST', `/nodes/${node.id}/receipt/close`, { choice: 'CASH' }), 201, 'imprimir');
  await api.pool.query(`update receipts set expires_at = now() - interval '1 minute' where id = $1`, [r.id]);
  const res = await api.call('POST', '/receipts/redeem', { codes: [r.code] });
  expectStatus(res, 409, 'vencido');
  assert.match(res.body.message, /vencido/);
  const pub = expectStatus(await api.call('GET', `/receipts/${r.code}`), 200, 'consulta');
  assert.equal(pub.status, 'EXPIRED');
});

test('puntos de canje y comercios son públicos para el mapa', async () => {
  const p = expectStatus(await api.call('GET', '/redemption-points'), 200, 'puntos');
  assert.ok(Array.isArray(p));
  const m = expectStatus(await api.call('GET', '/merchants'), 200, 'comercios');
  assert.ok(m.some((x: any) => x.id === merchantId && typeof x.lat === 'number'));
});
