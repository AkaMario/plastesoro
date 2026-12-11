import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { depositSigningPayload } from '@plastesoro/contracts';
import { nodeKey, randomDeposit, signDeposit, telemetryFrom } from '../src/lib.mjs';

const NODE = '11111111-2222-3333-4444-555555555555';

test('la firma es HMAC-SHA256 del payload canónico con la llave derivada de la caneca', () => {
  const e = { idempotencyKey: 'k-1', nodeId: NODE, accepted: true, polymer: 'PET', weightGrams: 850, capturedAt: '2026-12-11T15:00:00.000Z' };
  const signed = signDeposit(e, 'maestra');
  const key = createHmac('sha256', 'maestra').update(`node:${NODE}`).digest();
  const expected = createHmac('sha256', key).update(`k-1|${NODE}|||1|PET|850|2026-12-11T15:00:00.000Z`).digest('hex');
  assert.equal(depositSigningPayload(e), `k-1|${NODE}|||1|PET|850|2026-12-11T15:00:00.000Z`);
  assert.equal(signed.signature, expected);
  assert.match(signed.signature, /^[0-9a-f]{64}$/);
});

test('cambiar cualquier campo firmado o la llave cambia la firma', () => {
  const e = { idempotencyKey: 'k-2', nodeId: NODE, userId: 'u', accepted: true, polymer: 'HDPE', weightGrams: 400, capturedAt: '2026-12-11T15:00:00.000Z' };
  const a = signDeposit(e, 'maestra').signature;
  assert.notEqual(signDeposit({ ...e, weightGrams: 401 }, 'maestra').signature, a);
  assert.notEqual(signDeposit({ ...e, accepted: false }, 'maestra').signature, a);
  assert.notEqual(signDeposit(e, 'otra').signature, a);
  assert.notDeepEqual(nodeKey('maestra', NODE), nodeKey('maestra', 'otro-nodo'));
});

test('depósitos simulados: aceptados con peso y polímero; rechazados con motivo', () => {
  let i = 0;
  const seq = [0.5, 0.0, 0.3, 0.05, 0.9];
  const rand = () => seq[i++ % seq.length];
  const ok = randomDeposit({ nodeId: NODE, polymers: ['PET', 'PP'], rand });
  assert.equal(ok.accepted, true);
  assert.equal(ok.polymer, 'PET');
  assert.ok(ok.weightGrams >= 200 && ok.weightGrams < 1500);
  const rej = randomDeposit({ nodeId: NODE, rejectRate: 1, rand: () => 0.4 });
  assert.equal(rej.accepted, false);
  assert.ok(rej.rejectionReason);
});

test('telemetría a partir del estado de los bloques', () => {
  const t = telemetryFrom({ blocks: [{ id: 'b1', fill_ratio: '0.8100', locked: true }] }, { batteryPct: 90 });
  assert.deepEqual(t.blocks, [{ blockId: 'b1', fillRatio: 0.81, locked: true }]);
  assert.equal(t.batteryPct, 90);
});

test('las peticiones HTTP de la caneca van firmadas con método, ruta, hora y hash del cuerpo', async () => {
  const { nodeRequestHeaders } = await import('../src/lib.mjs');
  const { createHash } = await import('node:crypto');
  const raw = JSON.stringify({ a: 1 });
  const h = nodeRequestHeaders('maestra', NODE, 'post', '/deposits', raw, 1765465200000);
  const key = createHmac('sha256', 'maestra').update(`node:${NODE}`).digest();
  const payload = `POST\n/deposits\n1765465200000\n${createHash('sha256').update(raw).digest('hex')}`;
  assert.deepEqual(h, { 'x-node-id': NODE, 'x-node-timestamp': '1765465200000', 'x-node-signature': createHmac('sha256', key).update(payload).digest('hex') });
  assert.notEqual(nodeRequestHeaders('maestra', NODE, 'POST', '/deposits', '{"a":2}', 1765465200000)['x-node-signature'], h['x-node-signature']);
});
