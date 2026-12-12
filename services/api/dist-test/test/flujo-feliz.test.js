import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { currentPeriod } from '../src/common/zod.js';
import { deposit, expectStatus, lotPostingSum, north, openSession, scenario, signDeposit, startApi, payoutReady } from './helpers.js';
let api;
let s;
before(async () => {
    api = await startApi();
    s = await scenario(api);
});
after(async () => api?.close());
test('camino feliz: depósito → sellado → despacho → recolección → auditoría → liquidación', async () => {
    const { node, ana, luis, driver, validator, org } = s;
    assert.equal(Number(node.zone_multiplier), 1.55, 'el nodo toma el multiplicador de su zona (caño)');
    assert.equal(node.status, 'ACTIVE');
    // 1) Ana escanea el QR y deposita 5 kg de PET firmados por la caneca (sin userId: usa la sesión).
    await openSession(api, node.id, ana.id);
    const d1 = expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(node.id, { weightGrams: 5000 }))), 201, 'd1');
    assert.equal(d1.deposit.user_id, ana.id);
    assert.equal(d1.deposit.signed, true);
    assert.equal(Number(d1.deposit.value_cop), 9300); // 5 kg × 1200 × 1.55
    assert.equal(Number(d1.deposit.advance_cop), 5580); // 60 % por ser verificada con trust ≥ 70
    assert.equal(d1.lotSealed, false);
    let w = expectStatus(await api.call('GET', `/users/${ana.id}/wallet`), 200, 'wallet');
    assert.deepEqual([w.enValidacionCop, w.adelantoCop, w.disponibleCop, w.retirableCop], [3720, 5580, 0, 5580]);
    // El QR es de un solo uso.
    const qr = expectStatus(await api.call('GET', `/nodes/${node.id}/qr`), 200, 'qr');
    expectStatus(await api.call('POST', '/nodes/qr/claim', { token: qr.token, userId: luis.id }), 201, 'claim luis');
    expectStatus(await api.call('POST', '/nodes/qr/claim', { token: qr.token, userId: ana.id }), 401, 'reuso de QR');
    // 2) Luis deposita 3.5 kg: el bloque llega al 85 % → se sella y se despacha.
    const d2 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { weightGrams: 3500 })), 201, 'd2');
    assert.equal(d2.deposit.user_id, luis.id);
    assert.equal(Number(d2.deposit.value_cop), 6510);
    assert.equal(Number(d2.deposit.advance_cop), 0);
    assert.equal(d2.lotSealed, true);
    assert.equal(d1.deposit.lot_id, d2.deposit.lot_id);
    const lotId = d1.deposit.lot_id;
    let lot = expectStatus(await api.call('GET', `/lots/${lotId}`), 200, 'lote');
    assert.equal(lot.state, 'BLOCK_LOCKED_AWAITING_PICKUP');
    assert.equal(lot.estimated_weight_g, 8500);
    assert.ok(lot.seal_code?.startsWith('PS-'));
    assert.ok(lot.pickup_order_id, 'el despacho creó la orden');
    // El bloque 1 quedó sellado: el siguiente depósito de PET cae en cascada al bloque 2.
    const d3 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { userId: ana.id, weightGrams: 500 })), 201, 'd3');
    assert.notEqual(d3.deposit.lot_id, lotId);
    const n = expectStatus(await api.call('GET', `/nodes/${node.id}`), 200, 'nodo');
    assert.equal(n.blocks.find((b) => b.level === 1).locked, true);
    assert.equal(n.blocks.find((b) => b.level === 2).id, d3.deposit.block_id);
    // 3) Orden asignada al driver disponible más cercano.
    let order = expectStatus(await api.call('GET', `/pickup-orders/${lot.pickup_order_id}`), 200, 'orden');
    assert.equal(order.status, 'ASSIGNED');
    assert.equal(order.channel, 'OPEN_NETWORK');
    assert.equal(order.driver_user_id, driver.id);
    expectStatus(await api.call('POST', `/pickup-orders/${order.id}/accept`, { driverId: driver.id }), 201, 'aceptar');
    // 4) Puerta trasera: token con geocerca, de un solo uso.
    const far = north(s.base, 400);
    const near = north(s.base, 30);
    expectStatus(await api.call('POST', `/pickup-orders/${order.id}/rear-door-token`, { driverId: driver.id, nodeId: node.id, ...far }), 403, 'token lejos');
    expectStatus(await api.call('POST', `/pickup-orders/${order.id}/rear-door-token`, { driverId: luis.id, nodeId: node.id, ...near }), 403, 'otro driver');
    const door = expectStatus(await api.call('POST', `/pickup-orders/${order.id}/rear-door-token`, { driverId: driver.id, nodeId: node.id, ...near }), 201, 'token');
    const open = expectStatus(await api.call('POST', `/nodes/${node.id}/rear-door/verify`, { token: door.token }), 201, 'abrir');
    assert.equal(open.open, true);
    expectStatus(await api.call('POST', `/nodes/${node.id}/rear-door/verify`, { token: door.token }), 401, 'reuso de token');
    // 5) Recolección: precinto y geocerca.
    expectStatus(await api.call('POST', `/lots/${lotId}/collect`, { driverId: driver.id, sealCode: 'PS-FALSO', ...near }), 403, 'precinto falso');
    expectStatus(await api.call('POST', `/lots/${lotId}/collect`, { driverId: driver.id, sealCode: lot.seal_code, ...far }), 403, 'fuera de geocerca');
    lot = expectStatus(await api.call('POST', `/lots/${lotId}/collect`, { driverId: driver.id, sealCode: lot.seal_code, ...near }), 201, 'recoger');
    assert.equal(lot.state, 'IN_TRANSIT');
    const n2 = expectStatus(await api.call('GET', `/nodes/${node.id}`), 200, 'nodo');
    const b1 = n2.blocks.find((b) => b.level === 1);
    assert.equal(b1.locked, false);
    assert.equal(Number(b1.fill_ratio), 0);
    order = expectStatus(await api.call('POST', `/pickup-orders/${order.id}/deliver`, { driverId: driver.id }), 201, 'entregar');
    assert.equal(order.status, 'DELIVERED');
    // 6) Auditoría en Punto 2: 8 kg netos de 8.5 estimados → liquidación proporcional.
    lot = expectStatus(await api.call('POST', `/lots/${lotId}/audit`, { validatorId: validator.id, approved: true, netWeightG: 8000, purity: 0.95 }), 201, 'auditar');
    assert.equal(lot.state, 'SETTLED');
    const ratio = 8000 / 8500;
    const fAna = Math.round(9300 * ratio);
    const fLuis = Math.round(6510 * ratio);
    w = expectStatus(await api.call('GET', `/users/${ana.id}/wallet`), 200, 'wallet ana');
    // Ana conserva el HOLD y ADVANCE del depósito d3 (lote abierto): 930 retenidos, 558 adelantados.
    assert.equal(w.disponibleCop, fAna);
    assert.equal(w.adelantoCop, 558);
    assert.equal(w.enValidacionCop, 930 - 558);
    const wl = expectStatus(await api.call('GET', `/users/${luis.id}/wallet`), 200, 'wallet luis');
    assert.deepEqual([wl.enValidacionCop, wl.adelantoCop, wl.disponibleCop], [0, 0, fLuis]);
    const wd = expectStatus(await api.call('GET', `/users/${driver.id}/wallet`), 200, 'wallet driver');
    assert.equal(wd.disponibleCop, 2400); // 8 kg × 300
    // Saldos cuadrados: los asientos del lote suman cero y el escrow vuelve a cero.
    const sums = await lotPostingSum(api, lotId);
    assert.deepEqual(sums, { total: 0, escrow: 0 });
    const rel = await api.pool.query(`select a.owner_type, a.kind, p.amount_cop from ledger_transactions t join ledger_postings p on p.transaction_id = t.id
       join accounts a on a.id = p.account_id where t.lot_id = $1 and t.type = 'RELEASE'`, [lotId]);
    const get = (owner, kind) => rel.rows.filter((r) => r.owner_type === owner && r.kind === kind).reduce((x, r) => x + Number(r.amount_cop), 0);
    assert.equal(get('ORG', 'POR_COBRAR'), -16000);
    assert.equal(get('PLATFORM', 'INGRESOS'), 16000 - fAna - fLuis - 2400);
    // Trust +1 a quienes aportaron al lote aprobado.
    assert.equal(expectStatus(await api.call('GET', `/users/${ana.id}`), 200, 'ana').trust_score, 81);
    assert.equal(expectStatus(await api.call('GET', `/users/${luis.id}`), 200, 'luis').trust_score, 51);
    // Historia del lote (FSM completa).
    const hist = expectStatus(await api.call('GET', `/lots/${lotId}/history`), 200, 'historia');
    const states = hist.map((h) => h.to_state).filter((x, i, a) => x !== a[i - 1]);
    assert.deepEqual(states, ['CAPTURED_PENDING_AUDIT', 'BLOCK_LOCKED_AWAITING_PICKUP', 'IN_TRANSIT', 'AUDITED_APPROVED', 'SETTLED']);
    // Liquidar otra vez no duplica nada.
    expectStatus(await api.call('POST', `/lots/${lotId}/settle`), 201, 'settle repetido');
    assert.deepEqual(await lotPostingSum(api, lotId), { total: 0, escrow: 0 });
    assert.equal(expectStatus(await api.call('GET', `/users/${driver.id}/wallet`), 200, 'wallet').disponibleCop, 2400);
    // 7) Retiro: primero del adelanto, luego de disponible; no más que lo retirable.
    const { methodId } = await payoutReady(api, ana.id);
    const p = expectStatus(await api.call('POST', `/users/${ana.id}/payouts`, { amountCop: 1000, methodId, idempotencyKey: 'retiro-1' }), 201, 'retiro').payout;
    assert.deepEqual([Number(p.from_advance_cop), Number(p.from_available_cop)], [558, 442]);
    assert.equal(p.status, 'PROCESSING');
    const again = expectStatus(await api.call('POST', `/users/${ana.id}/payouts`, { amountCop: 1000, methodId, idempotencyKey: 'retiro-1' }), 200, 'retiro repetido');
    assert.equal(again.payout.id, p.id);
    expectStatus(await api.call('POST', `/users/${ana.id}/payouts`, { amountCop: 10_000_000, methodId }), 422, 'retiro excesivo');
    w = expectStatus(await api.call('GET', `/users/${ana.id}/wallet`), 200, 'wallet ana');
    assert.equal(w.retirableCop, fAna + 558 - 1000);
    assert.equal(w.retirosEnCursoCop, 1000);
    // 8) Facturación y Ley REP.
    const period = currentPeriod();
    const bill = expectStatus(await api.call('GET', `/billing/organizations/${org.id}/summary?period=${period}`), 200, 'facturación');
    const kind = (k) => bill.byKind.find((x) => x.kind === k);
    assert.equal(Number(kind('SETUP').amount_cop), 450000);
    assert.equal(Number(kind('PER_KG').amount_cop), 16000);
    assert.equal(Number(kind('PER_KG').quantity_kg), 8);
    const cert = expectStatus(await api.call('POST', '/compliance/certificates', { organizationId: org.id, period }), 201, 'certificado');
    assert.equal(Number(cert.total_kg), 8);
    assert.equal(cert.content.kgPorPolimero.PET, 8);
    const ver = expectStatus(await api.call('GET', `/compliance/certificates/verify/${cert.verification_code}`), 200, 'verificar');
    assert.equal(ver.valid, true);
    const cert2 = expectStatus(await api.call('POST', '/compliance/certificates', { organizationId: org.id, period }), 201, 'certificado 2');
    assert.equal(cert2.verification_code, cert.verification_code);
    // 9) Ledger íntegro.
    const v = expectStatus(await api.call('GET', '/ledger/verify'), 200, 'verify');
    assert.equal(v.ok, true, JSON.stringify(v));
});
test('geo: nodos cercanos con disponibilidad y multiplicador; desempeño por zona', async () => {
    const near = expectStatus(await api.call('GET', `/geo/nodes/nearby?lat=${s.base.lat}&lng=${s.base.lng}&radiusM=1000`), 200, 'cercanos');
    const mine = near.find((x) => x.id === s.node.id);
    assert.ok(mine);
    assert.equal(Number(mine.multiplier), 1.55);
    assert.equal(mine.available, true);
    const perf = expectStatus(await api.call('GET', '/geo/zones/performance'), 200, 'desempeño');
    const z = perf.find((x) => x.id === s.zone.id);
    assert.ok(z.kg >= 8.5);
    expectStatus(await api.call('GET', '/geo/heatmap?cell=0.01'), 200, 'heatmap');
    const low = expectStatus(await api.call('GET', '/geo/nodes/low-activity?maxDeposits=100'), 200, 'baja concurrencia');
    assert.ok(low.some((x) => x.id === s.node.id));
});
//# sourceMappingURL=flujo-feliz.test.js.map