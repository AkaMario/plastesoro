import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { LivePayoutsBlockedError, WOMPI_PAYOUTS_URLS, WompiPayoutProvider, wompiEventChecksum } from '../src/payouts/providers.js';
import { deposit, expectStatus, payoutReady, randomCedula, scenario, startApi } from './helpers.js';
let api;
const WEBHOOK_SECRET = 'secreto-webhook-sandbox-prueba';
before(async () => {
    api = await startApi({ PAYOUT_SANDBOX_WEBHOOK_SECRET: WEBHOOK_SECRET });
});
after(async () => api?.close());
/** Webhook firmado como lo enviaría la pasarela SANDBOX. */
async function webhook(body, secret = WEBHOOK_SECRET) {
    const raw = JSON.stringify(body);
    const sig = createHmac('sha256', secret).update(raw).digest('hex');
    const res = await fetch((await api.app.getUrl()).replace('[::1]', '127.0.0.1') + '/payouts/webhook/sandbox', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-sandbox-signature': sig },
        body: raw,
    });
    return { status: res.status, body: await res.json() };
}
/** Ciudadana con 5.580 COP de adelanto (5 kg de PET en caño, verificada, trust 80). */
async function citizenWithBalance() {
    const s = await scenario(api);
    expectStatus(await api.call('POST', '/deposits', deposit(s.node.id, { userId: s.ana.id, weightGrams: 5000 })), 201, 'depósito');
    const w = expectStatus(await api.call('GET', `/users/${s.ana.id}/wallet`), 200, 'wallet');
    assert.equal(w.retirableCop, 5580);
    return s;
}
async function balances(payoutId) {
    const r = await api.pool.query(`select t.type, sum(p.amount_cop)::bigint as total,
            sum(p.amount_cop) filter (where a.kind = 'PAGOS_EN_TRANSITO')::bigint as transito,
            sum(p.amount_cop) filter (where a.kind = 'PAGOS_SALIENTES')::bigint as salientes
       from ledger_transactions t join ledger_postings p on p.transaction_id = t.id join accounts a on a.id = p.account_id
      where t.idempotency_key like '%' || $1 group by t.type`, [payoutId]);
    return Object.fromEntries(r.rows.map((x) => [x.type, { total: Number(x.total), transito: Number(x.transito ?? 0), salientes: Number(x.salientes ?? 0) }]));
}
test('sin KYC aprobado no hay medios de pago ni retiros', async () => {
    const s = await citizenWithBalance();
    const m = { type: 'NEQUI', holderName: 'Ana', destination: '3001234567', holderDocument: randomCedula() };
    expectStatus(await api.call('POST', `/users/${s.ana.id}/payout-methods`, m), 403, 'medio sin KYC');
    expectStatus(await api.call('POST', `/users/${s.ana.id}/payouts`, { amountCop: 2000, methodId: randomUUID() }), 403, 'retiro sin KYC');
});
test('KYC: solo hash con sal y últimos 4; un documento no verifica dos cuentas; el titular debe coincidir', async () => {
    const s = await scenario(api);
    const cedula = randomCedula();
    const v = expectStatus(await api.call('POST', `/users/${s.ana.id}/verifications`, { documentType: 'CC', documentNumber: `${cedula.slice(0, 4)}.${cedula.slice(4)}`, fullName: 'Ana' }), 201, 'kyc');
    assert.equal(v.document_last4, cedula.slice(-4));
    assert.equal(v.document_hash, undefined, 'la API no expone el hash');
    const row = (await api.pool.query(`select * from verifications where id = $1`, [v.id])).rows[0];
    assert.ok(!JSON.stringify(row).includes(cedula), 'el número completo no se guarda');
    assert.notEqual(row.document_hash, createHash('sha256').update(cedula).digest('hex'), 'no es un sha256 sin sal');
    expectStatus(await api.call('POST', `/users/${s.ana.id}/verifications`, { documentType: 'CC', documentNumber: cedula, fullName: 'Ana' }), 409, 'doble pendiente');
    expectStatus(await api.call('POST', `/verifications/${v.id}/review`, { approved: true }), 201, 'aprobar');
    assert.equal(expectStatus(await api.call('GET', `/users/${s.ana.id}`), 200, 'ana').verified, true);
    expectStatus(await api.call('POST', `/verifications/${v.id}/review`, { approved: false, reason: 'tarde' }), 409, 'revisar dos veces');
    await assert.rejects(api.pool.query(`update verifications set document_last4 = '0000' where id = $1`, [v.id]), /inmutables|revisada/);
    // El mismo documento en otra cuenta no se puede aprobar.
    const v2 = expectStatus(await api.call('POST', `/users/${s.luis.id}/verifications`, { documentType: 'CC', documentNumber: cedula, fullName: 'Luis' }), 201, 'kyc luis');
    expectStatus(await api.call('POST', `/verifications/${v2.id}/review`, { approved: true }), 409, 'documento duplicado');
    // Medio de pago con un titular distinto al verificado: rechazado.
    expectStatus(await api.call('POST', `/users/${s.ana.id}/payout-methods`, { type: 'NEQUI', holderName: 'Otro', destination: '3001234567', holderDocument: randomCedula() }), 422, 'titular distinto');
    const m = expectStatus(await api.call('POST', `/users/${s.ana.id}/payout-methods`, { type: 'BRE_B', holderName: 'Ana', destination: '@ANARECICLA' }), 201, 'bre-b');
    assert.equal(m.destination_masked, '••••ICLA');
    const raw = (await api.pool.query(`select destination_encrypted from payout_methods where id = $1`, [m.id])).rows[0];
    assert.ok(!raw.destination_encrypted.includes('ANARECICLA'), 'destino cifrado');
});
test('retiro pagado: usuario → tránsito → salientes, webhook idempotente y firmado', async () => {
    const s = await citizenWithBalance();
    const { methodId } = await payoutReady(api, s.ana.id);
    expectStatus(await api.call('POST', `/users/${s.ana.id}/payouts`, { amountCop: 500, methodId }), 422, 'bajo el mínimo');
    expectStatus(await api.call('POST', `/users/${s.ana.id}/payouts`, { amountCop: 999_999, methodId }), 422, 'saldo insuficiente');
    const r = expectStatus(await api.call('POST', `/users/${s.ana.id}/payouts`, { amountCop: 3000, methodId, idempotencyKey: 'pagado-1' }), 201, 'retiro');
    const p = r.payout;
    assert.equal(p.status, 'PROCESSING');
    assert.equal(p.provider, 'SANDBOX');
    assert.equal(p.provider_reference, `sbx_${p.id}`);
    let w = expectStatus(await api.call('GET', `/users/${s.ana.id}/wallet`), 200, 'wallet');
    assert.equal(w.retirableCop, 2580);
    assert.equal(w.retirosEnCursoCop, 3000);
    expectStatus(await api.call('POST', `/payouts/${p.id}/cancel`), 409, 'ya enviado no se cancela');
    expectStatus(await webhook({ eventId: 'evt-falso', reference: p.id, status: 'PAID' }, 'otro-secreto'), 401, 'firma inválida');
    const ev = { eventId: `evt-${randomUUID()}`, reference: p.id, status: 'PAID' };
    const first = expectStatus(await webhook(ev), 200, 'webhook');
    assert.deepEqual([first.duplicate, first.applied], [false, 1]);
    const dup = expectStatus(await webhook(ev), 200, 'webhook repetido');
    assert.equal(dup.duplicate, true);
    // Un FAILED tardío para un retiro ya pagado no lo reabre.
    expectStatus(await webhook({ eventId: `evt-${randomUUID()}`, reference: p.id, status: 'FAILED' }), 200, 'failed tardío');
    const done = expectStatus(await api.call('GET', `/payouts/${p.id}`), 200, 'retiro');
    assert.equal(done.status, 'PAID');
    const b = await balances(p.id);
    assert.deepEqual(b.PAYOUT, { total: 0, transito: 3000, salientes: 0 });
    assert.deepEqual(b.PAYOUT_SETTLED, { total: 0, transito: -3000, salientes: 3000 });
    assert.equal(b.PAYOUT_REVERSAL, undefined);
    w = expectStatus(await api.call('GET', `/users/${s.ana.id}/wallet`), 200, 'wallet');
    assert.deepEqual([w.retirableCop, w.retirosEnCursoCop], [2580, 0]);
    const notes = expectStatus(await api.call('GET', `/users/${s.ana.id}/notifications`), 200, 'bandeja');
    assert.ok(notes.some((n) => n.kind === 'PAYOUT_PAID'));
    assert.equal(expectStatus(await api.call('GET', '/ledger/verify'), 200, 'verify').ok, true);
});
test('retiro fallido: la reversa devuelve el saldo a las mismas cuentas y abre alerta', async () => {
    const s = await citizenWithBalance();
    const { methodId } = await payoutReady(api, s.ana.id);
    const p = expectStatus(await api.call('POST', `/users/${s.ana.id}/payouts`, { amountCop: 5000, methodId }), 201, 'retiro').payout;
    assert.deepEqual([Number(p.from_advance_cop), Number(p.from_available_cop)], [5000, 0]);
    expectStatus(await api.call('POST', `/payouts/${p.id}/sandbox/complete`, { outcome: 'FAILED', reason: 'Cuenta inexistente' }), 201, 'falla');
    const done = expectStatus(await api.call('GET', `/payouts/${p.id}`), 200, 'retiro');
    assert.equal(done.status, 'FAILED');
    assert.equal(done.failure_reason, 'Cuenta inexistente');
    const b = await balances(p.id);
    assert.deepEqual(b.PAYOUT_REVERSAL, { total: 0, transito: -5000, salientes: 0 });
    const w = expectStatus(await api.call('GET', `/users/${s.ana.id}/wallet`), 200, 'wallet');
    assert.deepEqual([w.adelantoCop, w.retirableCop, w.retirosEnCursoCop], [5580, 5580, 0]);
    const alerts = expectStatus(await api.call('GET', '/alerts?open=true&kind=PAYOUT_FAILED'), 200, 'alertas');
    assert.ok(alerts.some((a) => a.user_id === s.ana.id));
    await assert.rejects(api.pool.query(`update payout_requests set status = 'PAID' where id = $1`, [p.id]), /no permitida|cerrado/);
    assert.equal(expectStatus(await api.call('GET', '/ledger/verify'), 200, 'verify').ok, true);
});
test('Wompi: checksum de eventos, centavos, y bloqueo de producción sin PAYOUTS_LIVE_ENABLED', async () => {
    const base = { apiKey: 'test-key', principalUserId: 'principal', accountId: 'acc-1', eventsSecret: 'test_events_secreto', bankIdNequi: 'bank-nequi', liveEnabled: false, production: false };
    assert.throws(() => new WompiPayoutProvider({ ...base, env: 'production' }), LivePayoutsBlockedError);
    assert.throws(() => new WompiPayoutProvider({ ...base, env: 'sandbox', baseUrl: WOMPI_PAYOUTS_URLS.production }), LivePayoutsBlockedError);
    assert.throws(() => new WompiPayoutProvider({ ...base, env: 'sandbox', eventsSecret: 'prod_events_x' }), LivePayoutsBlockedError);
    assert.throws(() => new WompiPayoutProvider({ ...base, env: 'sandbox', apiKey: undefined }), /WOMPI_PAYOUTS_API_KEY/);
    const calls = [];
    const fakeFetch = (async (url, init) => {
        calls.push({ url, init });
        return new Response(JSON.stringify({ data: { payoutId: 'wompi-lote-1' } }), { status: 201 });
    });
    const w = new WompiPayoutProvider({ ...base, env: 'sandbox' }, fakeFetch);
    assert.equal(w.live, false);
    const payoutId = randomUUID();
    const r = await w.submit({
        payoutId, amountCop: 25000, email: 'ana@prueba.co',
        method: { type: 'NEQUI', holderName: 'Ana', destination: '3001234567', bankCode: null, accountType: null, holderDocument: '1047000000', holderDocumentType: 'CC' },
    });
    assert.deepEqual(r, { outcome: 'PROCESSING', providerReference: 'wompi-lote-1' });
    assert.equal(calls[0].url, `${WOMPI_PAYOUTS_URLS.sandbox}/payouts`);
    assert.equal(calls[0].init.headers['idempotency-key'], payoutId);
    const sent = JSON.parse(calls[0].init.body);
    assert.equal(sent.transactions[0].amount, 2_500_000, 'montos en centavos');
    assert.equal(sent.transactions[0].bankId, 'bank-nequi');
    assert.equal(sent.transactions[0].reference, payoutId);
    const event = {
        event: 'transaction.updated',
        data: { transaction: { id: 'tx-1', reference: payoutId, status: 'APPROVED', amountInCents: 2_500_000 } },
        signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amountInCents'], checksum: '' },
        timestamp: 1765465200000,
    };
    const expected = createHash('sha256').update(`tx-1APPROVED25000001765465200000test_events_secreto`).digest('hex');
    assert.equal(wompiEventChecksum(event, 'test_events_secreto'), expected);
    event.signature.checksum = expected;
    const parsed = w.parseWebhook({ 'x-event-checksum': expected }, Buffer.from(''), event);
    assert.deepEqual(parsed.updates, [{ reference: payoutId, outcome: 'PAID', failureReason: undefined }]);
    assert.throws(() => w.parseWebhook({ 'x-event-checksum': '0'.repeat(64) }, Buffer.from(''), event), /Checksum/);
});
//# sourceMappingURL=pagos.test.js.map