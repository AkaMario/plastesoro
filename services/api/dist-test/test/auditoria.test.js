import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { deposit, expectStatus, north, randomBase, scenario, startApi } from './helpers.js';
let api;
before(async () => {
    api = await startApi();
});
after(async () => api?.close());
/** Lote sellado (8,5 kg) con orden asignada y ya recogido por el driver. */
async function collectedLot() {
    const s = await scenario(api);
    const d1 = expectStatus(await api.call('POST', '/deposits', deposit(s.node.id, { userId: s.ana.id, weightGrams: 5000 })), 201, 'd1');
    const d2 = expectStatus(await api.call('POST', '/deposits', deposit(s.node.id, { userId: s.luis.id, weightGrams: 3500 })), 201, 'd2');
    assert.equal(d2.lotSealed, true);
    const lot = expectStatus(await api.call('GET', `/lots/${d1.deposit.lot_id}`), 200, 'lote');
    const order = expectStatus(await api.call('GET', `/pickup-orders/${lot.pickup_order_id}`), 200, 'orden');
    assert.deepEqual(order.stops.map((x) => [x.seq, x.node_id, x.status]), [[1, s.node.id, 'PENDING']]);
    expectStatus(await api.call('POST', `/lots/${lot.id}/collect`, { driverId: s.driver.id, sealCode: lot.seal_code, ...north(s.base, 15) }), 201, 'recoger');
    return { s, lot, d1, d2, orderId: lot.pickup_order_id };
}
test('trust_events: cada cambio queda con motivo y lote; el score se reconstruye del historial', async () => {
    const { s, lot, d2 } = await collectedLot();
    expectStatus(await api.call('POST', `/lots/${lot.id}/audit`, { validatorId: s.validator.id, approved: false, reason: 'Vidrio', offendingDepositIds: [d2.deposit.id] }), 201, 'rechazo');
    const ev = expectStatus(await api.call('GET', `/users/${s.luis.id}/trust-events`), 200, 'eventos');
    assert.deepEqual(ev.map((e) => [e.reason, e.delta, e.score_after]), [['LOT_REJECTED_OFFENDER', -10, 40], ['INITIAL', 50, 50]]);
    assert.equal(ev[0].lot_id, lot.id);
    expectStatus(await api.call('PATCH', `/users/${s.luis.id}`, { trustScore: 65 }), 200, 'ajuste manual');
    const r = expectStatus(await api.call('POST', `/users/${s.luis.id}/trust/recompute`), 201, 'recalcular');
    assert.deepEqual([r.storedScore, r.computedScore, r.consistent], [65, 65, true]);
    const manual = (await api.pool.query(`select delta from trust_events where user_id = $1 and reason = 'MANUAL'`, [s.luis.id])).rows;
    assert.deepEqual(manual.map((x) => x.delta), [25]);
    // Si alguien toca users.trust_score por fuera, recompute lo detecta y lo corrige.
    await api.pool.query(`update users set trust_score = 99 where id = $1`, [s.luis.id]);
    const fix = expectStatus(await api.call('POST', `/users/${s.luis.id}/trust/recompute`), 201, 'corregir');
    assert.deepEqual([fix.storedScore, fix.computedScore, fix.fixed], [99, 65, true]);
    await assert.rejects(api.pool.query(`update trust_events set delta = 0 where user_id = $1`, [s.luis.id]), /append-only/);
});
test('inspecciones con fotos; la disputa se resuelve con reinspección', async () => {
    const s = await scenario(api);
    const d = expectStatus(await api.call('POST', '/deposits', deposit(s.node.id, { userId: s.ana.id, weightGrams: 2000 })), 201, 'd');
    const lotId = d.deposit.lot_id;
    expectStatus(await api.call('POST', `/lots/${lotId}/dispute`, { reason: 'Ana reclama el peso' }), 201, 'disputa');
    const alerts = expectStatus(await api.call('GET', '/alerts?open=true&kind=LOT_DISPUTED'), 200, 'alertas');
    assert.ok(alerts.some((a) => a.lot_id === lotId));
    const r = expectStatus(await api.call('POST', `/lots/${lotId}/audit`, { validatorId: s.validator.id, approved: true, netWeightG: 2000, photos: ['punto2/reinspeccion/bascula.jpg'] }), 201, 'reinspección');
    assert.equal(r.state, 'SETTLED');
    const ins = expectStatus(await api.call('GET', `/lots/${lotId}/inspections`), 200, 'inspecciones');
    assert.equal(ins.length, 1);
    assert.equal(ins[0].kind, 'REINSPECTION');
    assert.deepEqual(ins[0].photos, [{ path: 'punto2/reinspeccion/bascula.jpg' }]);
    const notes = expectStatus(await api.call('GET', `/users/${s.ana.id}/notifications`), 200, 'bandeja');
    assert.ok(notes.some((n) => n.kind === 'LOT_SETTLED'));
    const read = expectStatus(await api.call('POST', `/notifications/${notes[0].id}/read`), 201, 'leída');
    assert.ok(read.read_at);
});
test('bitácora de la garita, paradas de ruta y alerta de batería sin duplicados', async () => {
    const { s, lot, orderId } = await collectedLot();
    expectStatus(await api.call('POST', '/deposits', deposit(s.node.id, { userId: s.ana.id, accepted: false, polymer: undefined, weightGrams: undefined, rejectionReason: 'Vidrio' })), 201, 'rechazo en compuerta');
    const order = expectStatus(await api.call('GET', `/pickup-orders/${orderId}`), 200, 'orden');
    assert.equal(order.stops[0].status, 'COLLECTED');
    // Puerta trasera: token válido abre y queda registrado; repetido se niega y también queda.
    const t = expectStatus(await api.call('POST', `/pickup-orders/${orderId}/rear-door-token`, { driverId: s.driver.id, nodeId: s.node.id, ...north(s.base, 10) }), 201, 'token');
    expectStatus(await api.call('POST', `/nodes/${s.node.id}/rear-door/verify`, { token: t.token }), 201, 'abrir');
    expectStatus(await api.call('POST', `/nodes/${s.node.id}/rear-door/verify`, { token: t.token }), 401, 'repetido');
    for (const pct of [15, 12]) {
        expectStatus(await api.call('POST', `/nodes/${s.node.id}/telemetry`, { batteryPct: pct, blocks: [{ level: 2, fillRatio: 0.1 }] }), 201, 'telemetría');
    }
    const ev = expectStatus(await api.call('GET', `/nodes/${s.node.id}/events`), 200, 'eventos');
    const types = ev.map((e) => e.type);
    for (const t of ['BLOCK_SEALED', 'BLOCK_EMPTIED', 'GATE_REJECTED', 'REAR_DOOR_OPENED', 'REAR_DOOR_DENIED', 'LOW_BATTERY'])
        assert.ok(types.includes(t), `falta ${t}`);
    assert.equal(types.filter((x) => x === 'LOW_BATTERY').length, 1, 'una sola vez mientras la alerta siga abierta');
    const sealed = ev.find((e) => e.type === 'BLOCK_SEALED');
    assert.equal(sealed.payload.lotId, lot.id);
    const bat = expectStatus(await api.call('GET', '/alerts?open=true&kind=LOW_BATTERY'), 200, 'alertas').filter((a) => a.node_id === s.node.id);
    assert.equal(bat.length, 1);
    expectStatus(await api.call('POST', `/alerts/${bat[0].id}/resolve`), 201, 'resolver');
    // Mantenimiento: abre (pasa a MAINTENANCE) y cierra (reactiva).
    const m = expectStatus(await api.call('POST', `/nodes/${s.node.id}/maintenance`, { kind: 'BATERIA', description: 'Cambio de batería', setMaintenanceStatus: true }), 201, 'mantenimiento');
    assert.equal(expectStatus(await api.call('GET', `/nodes/${s.node.id}`), 200, 'nodo').status, 'MAINTENANCE');
    expectStatus(await api.call('POST', `/nodes/maintenance/${m.id}/close`, { resolution: 'Listo', reactivate: true }), 201, 'cerrar');
    assert.equal(expectStatus(await api.call('GET', `/nodes/${s.node.id}`), 200, 'nodo').status, 'ACTIVE');
    await assert.rejects(api.pool.query(`delete from node_events where node_id = $1`, [s.node.id]), /append-only/);
});
test('admin_actions registra cambios de configuración con antes y después', async () => {
    const s = await scenario(api);
    expectStatus(await api.call('PATCH', `/organizations/${s.org.id}`, { pricePerKgCop: 2500 }), 200, 'precio');
    const a = expectStatus(await api.call('GET', `/admin/actions?table=organizations&targetId=${s.org.id}`), 200, 'bitácora');
    const upd = a.find((x) => x.action === 'organization.update');
    assert.equal(upd.before.price_per_kg_cop, 2000);
    assert.equal(upd.after.price_per_kg_cop, 2500);
    assert.equal(upd.actor_label, 'auth-disabled');
    expectStatus(await api.call('POST', `/nodes/${s.node.id}/status`, { status: 'INACTIVE' }), 201, 'estado');
    const n = (await api.pool.query(`select before, after from admin_actions where target_id = $1 and action = 'node.status'`, [s.node.id])).rows[0];
    assert.deepEqual([n.before.status, n.after.status], ['ACTIVE', 'INACTIVE']);
    await assert.rejects(api.pool.query(`update admin_actions set action = 'x' where target_id = $1`, [s.org.id]), /append-only/);
});
test('integridad: depósito aceptado completo, dueño de cada cuenta y organización Plastesoro sin facturación', async () => {
    const s = await scenario(api);
    await assert.rejects(api.pool.query(`insert into deposits (idempotency_key, node_id, accepted, captured_at) values ($1, $2, true, now())`, [`x-${randomUUID()}`, s.node.id]), /deposits_accepted_complete/);
    await assert.rejects(api.pool.query(`insert into accounts (owner_type, owner_id, kind) values ('USER', $1, 'DISPONIBLE')`, [s.org.id]), /usuario existente/);
    await assert.rejects(api.pool.query(`insert into accounts (owner_type, owner_id, kind) values ('ORG', $1, 'POR_COBRAR')`, [s.ana.id]), /organización existente/);
    await assert.rejects(api.pool.query(`insert into accounts (owner_type, owner_id, kind) values ('USER', $1, 'INGRESOS')`, [s.ana.id]), /plataforma/);
    const plat = (await api.pool.query(`select id, price_per_kg_cop from organizations where is_platform`)).rows;
    assert.equal(plat.length, 1);
    const node = expectStatus(await api.call('POST', '/nodes', { code: `PLAYA-${randomUUID().slice(0, 6)}`, name: 'Garita pública', organizationId: plat[0].id, ...randomBase() }), 201, 'nodo público');
    expectStatus(await api.call('POST', `/nodes/${node.id}/activate`), 201, 'activar');
    const charges = (await api.pool.query(`select count(*)::int as n from billing_charges where node_id = $1`, [node.id])).rows[0];
    assert.equal(charges.n, 0, 'a Plastesoro no se le factura su propio nodo');
});
//# sourceMappingURL=auditoria.test.js.map