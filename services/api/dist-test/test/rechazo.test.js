import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { deposit, expectStatus, lotPostingSum, north, payoutReady, scenario, startApi } from './helpers.js';
let api;
before(async () => {
    api = await startApi();
});
after(async () => api?.close());
test('rechazo en Punto 2: reversa, deuda del adelanto retirado y penalización solo al infractor', async () => {
    const s = await scenario(api);
    const { node, ana, luis, driver, validator } = s;
    const d1 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { userId: ana.id, weightGrams: 5000 })), 201, 'd1');
    // Ana retira 5.000 de su adelanto (5.580) antes de la auditoría.
    const { methodId } = await payoutReady(api, ana.id);
    const retiro = expectStatus(await api.call('POST', `/users/${ana.id}/payouts`, { amountCop: 5000, methodId }), 201, 'retiro');
    expectStatus(await api.call('POST', `/payouts/${retiro.payout.id}/sandbox/complete`, { outcome: 'PAID' }), 201, 'pagado');
    const d2 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { userId: luis.id, weightGrams: 3500 })), 201, 'd2');
    assert.equal(d2.lotSealed, true);
    const lotId = d1.deposit.lot_id;
    const lot = expectStatus(await api.call('GET', `/lots/${lotId}`), 200, 'lote');
    const near = north(s.base, 20);
    expectStatus(await api.call('POST', `/lots/${lotId}/collect`, { driverId: driver.id, sealCode: lot.seal_code, ...near }), 201, 'recoger');
    const r = expectStatus(await api.call('POST', `/lots/${lotId}/audit`, {
        validatorId: validator.id, approved: false, netWeightG: 8100, reason: 'Contaminado con vidrio', offendingDepositIds: [d2.deposit.id],
    }), 201, 'rechazar');
    assert.equal(r.state, 'REJECTED');
    const wa = expectStatus(await api.call('GET', `/users/${ana.id}/wallet`), 200, 'wallet ana');
    assert.deepEqual([wa.enValidacionCop, wa.adelantoCop, wa.disponibleCop, wa.retirableCop, wa.deudaCop], [0, -5000, 0, 0, 5000]);
    const wl = expectStatus(await api.call('GET', `/users/${luis.id}/wallet`), 200, 'wallet luis');
    assert.deepEqual([wl.enValidacionCop, wl.adelantoCop, wl.disponibleCop], [0, 0, 0]);
    assert.deepEqual(await lotPostingSum(api, lotId), { total: 0, escrow: 0 });
    // Solo el infractor pierde confianza.
    assert.equal(expectStatus(await api.call('GET', `/users/${luis.id}`), 200, 'luis').trust_score, 40);
    assert.equal(expectStatus(await api.call('GET', `/users/${ana.id}`), 200, 'ana').trust_score, 80);
    // Un lote rechazado ya no se puede liquidar ni volver a auditar.
    expectStatus(await api.call('POST', `/lots/${lotId}/settle`), 409, 'liquidar rechazado');
    expectStatus(await api.call('POST', `/lots/${lotId}/audit`, { validatorId: validator.id, approved: true, netWeightG: 1 }), 409, 'reauditar');
    // Con deuda, el siguiente pago primero la cubre: no puede retirar hasta saldarla.
    expectStatus(await api.call('POST', `/users/${ana.id}/payouts`, { amountCop: 1000, methodId }), 422, 'retiro con deuda');
    const v = expectStatus(await api.call('GET', '/ledger/verify'), 200, 'verify');
    assert.equal(v.ok, true);
});
test('rechazo sin infractores identificados: −5 a todos; disputa congela el lote', async () => {
    const s = await scenario(api);
    const { node, ana, luis, driver, validator } = s;
    const d1 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { userId: ana.id, weightGrams: 4000 })), 201, 'd1');
    expectStatus(await api.call('POST', '/deposits', deposit(node.id, { userId: luis.id, weightGrams: 4000 })), 201, 'd2');
    const lot = expectStatus(await api.call('GET', `/lots/${d1.deposit.lot_id}`), 200, 'lote');
    expectStatus(await api.call('POST', `/lots/${lot.id}/collect`, { driverId: driver.id, sealCode: lot.seal_code, ...north(s.base, 10) }), 201, 'recoger');
    expectStatus(await api.call('POST', `/lots/${lot.id}/audit`, { validatorId: validator.id, approved: false, reason: 'Mezcla' }), 201, 'rechazar');
    assert.equal(expectStatus(await api.call('GET', `/users/${ana.id}`), 200, 'ana').trust_score, 75);
    assert.equal(expectStatus(await api.call('GET', `/users/${luis.id}`), 200, 'luis').trust_score, 45);
    // Disputa de un lote abierto.
    const d3 = expectStatus(await api.call('POST', '/deposits', deposit(node.id, { userId: ana.id, weightGrams: 1000 })), 201, 'd3');
    const disp = expectStatus(await api.call('POST', `/lots/${d3.deposit.lot_id}/dispute`, { reason: 'Usuario reclama peso' }), 201, 'disputa');
    assert.equal(disp.state, 'DISPUTED');
    expectStatus(await api.call('POST', `/lots/${d3.deposit.lot_id}/lock`, { sealCode: 'PS-MANUAL-1' }), 409, 'sellar en disputa');
});
//# sourceMappingURL=rechazo.test.js.map