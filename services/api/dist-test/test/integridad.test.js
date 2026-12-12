import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { computeLedgerHash } from '../src/ledger/ledger.service.js';
import { deposit, expectStatus, openSession, scenario, signDeposit, startApi } from './helpers.js';
let api;
before(async () => {
    // En este archivo la API exige depósitos firmados.
    api = await startApi({ REQUIRE_SIGNED_DEPOSITS: 'true' });
});
after(async () => api?.close());
test('idempotencia: el mismo depósito dos veces es uno solo', async () => {
    const s = await scenario(api);
    const e = signDeposit(deposit(s.node.id, { userId: s.ana.id, weightGrams: 1200 }));
    const a = expectStatus(await api.call('POST', '/deposits', e), 201, 'primero');
    const b = expectStatus(await api.call('POST', '/deposits', e), 200, 'repetido');
    assert.equal(b.replay, true);
    assert.equal(b.deposit.id, a.deposit.id);
    const r = await api.pool.query(`select type, count(*)::int n from ledger_transactions where deposit_id = $1 group by type order by type`, [a.deposit.id]);
    assert.deepEqual(r.rows, [{ type: 'ADVANCE', n: 1 }, { type: 'HOLD', n: 1 }]);
    const lot = expectStatus(await api.call('GET', `/lots/${a.deposit.lot_id}`), 200, 'lote');
    assert.equal(lot.estimated_weight_g, 1200);
});
test('idempotencia HTTP: Idempotency-Key repite la misma respuesta', async () => {
    const key = `org-${Date.now()}-${Math.random()}`;
    const body = { name: 'Org idempotente' };
    const a = await api.call('POST', '/organizations', body, { 'idempotency-key': key });
    const b = await api.call('POST', '/organizations', body, { 'idempotency-key': key });
    assert.equal(a.status, 201);
    assert.equal(b.status, 201);
    assert.equal(b.body.id, a.body.id);
    assert.equal(b.headers.get('idempotent-replay'), 'true');
    expectStatus(await api.call('POST', '/organizations', { name: 'Otra' }, { 'idempotency-key': key }), 422, 'misma llave, otro cuerpo');
});
test('firma HMAC: exige firma y rechaza firmas falsas', async () => {
    const s = await scenario(api);
    const e = deposit(s.node.id, { userId: s.ana.id });
    expectStatus(await api.call('POST', '/deposits', e), 401, 'sin firma');
    const signed = signDeposit(e);
    expectStatus(await api.call('POST', '/deposits', { ...signed, weightGrams: 9999 }), 401, 'firma de otro contenido');
    expectStatus(await api.call('POST', '/deposits', signDeposit(e, 'otra-llave-maestra')), 401, 'llave de otra caneca');
    expectStatus(await api.call('POST', '/deposits', signed), 201, 'firmado');
});
test('depósito rechazado por la compuerta: sin valor y sin asientos', async () => {
    const s = await scenario(api);
    await openSession(api, s.node.id, s.luis.id);
    const r = expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(s.node.id, { accepted: false, polymer: undefined, weightGrams: undefined, rejectionReason: 'METAL' }))), 201, 'rechazado');
    assert.equal(r.deposit.accepted, false);
    assert.equal(r.deposit.user_id, s.luis.id);
    assert.equal(Number(r.deposit.value_cop), 0);
    assert.equal(r.deposit.lot_id, null);
    const t = await api.pool.query(`select count(*)::int n from ledger_transactions where deposit_id = $1`, [r.deposit.id]);
    assert.equal(t.rows[0].n, 0);
});
test('FSM: no se liquida un lote sin auditar; nodo inactivo no recibe depósitos', async () => {
    const s = await scenario(api);
    const d = expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(s.node.id, { userId: s.ana.id }))), 201, 'dep');
    expectStatus(await api.call('POST', `/lots/${d.deposit.lot_id}/settle`), 409, 'settle sin auditar');
    expectStatus(await api.call('POST', `/lots/${d.deposit.lot_id}/audit`, { validatorId: s.validator.id, approved: true, netWeightG: 10 }), 409, 'auditar sin transporte');
    expectStatus(await api.call('POST', `/nodes/${s.node.id}/status`, { status: 'MAINTENANCE' }), 201, 'mantenimiento');
    expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(s.node.id, { userId: s.ana.id }))), 409, 'nodo inactivo');
});
test('telemetría al 80 % sella el lote; sin drivers la orden queda PENDING y un driver la toma', async () => {
    const s = await scenario(api, { withDriver: false });
    const d = expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(s.node.id, { userId: s.ana.id, weightGrams: 2000 }))), 201, 'dep');
    const t = expectStatus(await api.call('POST', `/nodes/${s.node.id}/telemetry`, { batteryPct: 87, blocks: [{ level: 1, fillRatio: 0.85 }] }), 201, 'telemetría');
    assert.deepEqual(t.sealedLots, [d.deposit.lot_id]);
    const lot = expectStatus(await api.call('GET', `/lots/${d.deposit.lot_id}`), 200, 'lote');
    assert.equal(lot.state, 'BLOCK_LOCKED_AWAITING_PICKUP');
    let order = expectStatus(await api.call('GET', `/pickup-orders/${lot.pickup_order_id}`), 200, 'orden');
    assert.equal(order.status, 'PENDING');
    assert.equal(order.driver_user_id, null);
    order = expectStatus(await api.call('POST', `/pickup-orders/${order.id}/accept`, { driverId: s.driver.id }), 201, 'aceptar');
    assert.equal(order.status, 'ASSIGNED');
    assert.equal(order.driver_user_id, s.driver.id);
    expectStatus(await api.call('POST', `/pickup-orders/${order.id}/accept`, { driverId: s.luis.id }), 403, 'no driver');
});
test('flota propia: la orden va al vehículo de la organización', async () => {
    const s = await scenario(api, { ownFleet: true });
    const fleetDriver = expectStatus(await api.call('POST', '/users', { role: 'FLEET_OPERATOR', fullName: 'Conductor flota', organizationId: s.org.id }), 201, 'conductor');
    const plate = `T${Math.floor(Math.random() * 1e6)}`;
    expectStatus(await api.call('POST', '/fleet-vehicles', { organizationId: s.org.id, plate, driverUserId: fleetDriver.id }), 201, 'vehículo');
    const d = expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(s.node.id, { userId: s.ana.id, weightGrams: 8000 }))), 201, 'dep');
    assert.equal(d.lotSealed, true);
    const lot = expectStatus(await api.call('GET', `/lots/${d.deposit.lot_id}`), 200, 'lote');
    const order = expectStatus(await api.call('GET', `/pickup-orders/${lot.pickup_order_id}`), 200, 'orden');
    assert.equal(order.channel, 'OWN_FLEET');
    assert.equal(order.driver_user_id, fleetDriver.id);
});
test('batching: lotes sellados a menos de 3 km van en la misma orden', async () => {
    const s = await scenario(api, { withDriver: false });
    const node2 = expectStatus(await api.call('POST', '/nodes', {
        code: `T2-${Date.now()}`, name: 'Nodo vecino', organizationId: s.org.id, lat: s.base.lat + 0.01, lng: s.base.lng,
        blocks: [{ level: 1, polymer: 'PET', capacityG: 10000 }, { level: 2, capacityG: 10000 }, { level: 3, capacityG: 10000 }],
    }), 201, 'nodo 2');
    expectStatus(await api.call('POST', `/nodes/${node2.id}/activate`), 201, 'activar');
    const a = expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(s.node.id, { userId: s.ana.id, weightGrams: 9000 }))), 201, 'a');
    // Sin drivers, el primer lote queda en una orden PENDING; la cancelamos para re-despachar en lote.
    const lotA = expectStatus(await api.call('GET', `/lots/${a.deposit.lot_id}`), 200, 'lote a');
    expectStatus(await api.call('POST', `/pickup-orders/${lotA.pickup_order_id}/cancel`), 201, 'cancelar');
    const b = expectStatus(await api.call('POST', '/deposits', signDeposit(deposit(node2.id, { userId: s.ana.id, weightGrams: 9000 }))), 201, 'b');
    const lotB = expectStatus(await api.call('GET', `/lots/${b.deposit.lot_id}`), 200, 'lote b');
    const order = expectStatus(await api.call('GET', `/pickup-orders/${lotB.pickup_order_id}`), 200, 'orden');
    assert.deepEqual(order.lots.map((l) => l.id).sort(), [a.deposit.lot_id, b.deposit.lot_id].sort());
    assert.equal(order.node_ids.length, 2);
});
test('ledger append-only, partida doble y cadena de hashes', async () => {
    const c = await api.pool.connect();
    try {
        for (const sql of [
            `update ledger_transactions set description = 'x' where seq = (select max(seq) from ledger_transactions)`,
            `delete from ledger_postings where id = (select max(id) from ledger_postings)`,
            `truncate ledger_postings`,
            `truncate lot_events`,
            `update lot_events set payload = '{}' where id = (select max(id) from lot_events)`,
        ]) {
            await assert.rejects(c.query(sql), /append-only/, sql);
        }
        // Un asiento descuadrado no sobrevive al COMMIT.
        await c.query('begin');
        const acc = await c.query(`select id from accounts limit 1`);
        await c.query(`insert into ledger_transactions (id, type, idempotency_key, hash, created_at) values (gen_random_uuid(), 'HOLD', $1, $1, now())`, [`prueba-${Date.now()}`]);
        await c.query(`insert into ledger_postings (transaction_id, account_id, amount_cop)
       select id, $1, 100 from ledger_transactions where idempotency_key like 'prueba-%' order by seq desc limit 1`, [acc.rows[0].id]);
        await assert.rejects(c.query('commit'), /al menos 2|descuadrado/);
    }
    finally {
        await c.query('rollback').catch(() => { });
        c.release();
    }
    const v = expectStatus(await api.call('GET', '/ledger/verify'), 200, 'verify');
    assert.equal(v.ok, true, JSON.stringify(v));
    assert.ok(v.transactions > 0);
    // La cadena detecta cualquier cambio: alterar un monto cambia el hash.
    const t = { id: 'a', type: 'HOLD', idempotencyKey: 'k', lotId: null, depositId: null, createdAt: new Date(0) };
    const h1 = computeLedgerHash(null, t, [{ accountId: 'x', amount: -5 }, { accountId: 'y', amount: 5 }]);
    const h2 = computeLedgerHash(null, t, [{ accountId: 'x', amount: -6 }, { accountId: 'y', amount: 6 }]);
    const h3 = computeLedgerHash('otro', t, [{ accountId: 'x', amount: -5 }, { accountId: 'y', amount: 5 }]);
    assert.notEqual(h1, h2);
    assert.notEqual(h1, h3);
});
test('facturación mensual idempotente', async () => {
    const s = await scenario(api);
    const now = new Date();
    const period = `${now.getUTCFullYear() + 1}-01`;
    const a = expectStatus(await api.call('POST', '/billing/run-monthly', { period }), 201, 'corrida');
    assert.ok(a.created >= 1);
    const b = expectStatus(await api.call('POST', '/billing/run-monthly', { period }), 201, 'corrida repetida');
    assert.equal(b.created, 0);
    const sum = expectStatus(await api.call('GET', `/billing/organizations/${s.org.id}/summary?period=${period}`), 200, 'resumen');
    assert.equal(sum.byKind.find((x) => x.kind === 'MONTHLY').charges, 1);
    assert.equal(sum.totalCop, 380000);
});
//# sourceMappingURL=integridad.test.js.map