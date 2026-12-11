import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LOT_STATES,
  LOT_TRANSITIONS,
  canTransition,
  transitionLot,
  isTerminalLotState,
  InvalidLotTransitionError,
  WALLET_STATUS,
  shouldDispatchPickup,
} from '../dist/index.js';

test('el camino feliz del lote llega a SETTLED', () => {
  let s = 'CAPTURED_PENDING_AUDIT';
  for (const next of ['BLOCK_LOCKED_AWAITING_PICKUP', 'IN_TRANSIT', 'AUDITED_APPROVED', 'SETTLED']) {
    s = transitionLot(s, next);
  }
  assert.equal(s, 'SETTLED');
  assert.ok(isTerminalLotState(s));
});

test('no se puede pagar un lote sin auditar', () => {
  assert.equal(canTransition('IN_TRANSIT', 'SETTLED'), false);
  assert.throws(() => transitionLot('CAPTURED_PENDING_AUDIT', 'SETTLED'), InvalidLotTransitionError);
});

test('un lote aprobado ya no puede rechazarse', () => {
  assert.equal(canTransition('AUDITED_APPROVED', 'REJECTED'), false);
});

test('todas las transiciones apuntan a estados conocidos y todo estado tiene estado de billetera', () => {
  for (const s of LOT_STATES) {
    for (const to of LOT_TRANSITIONS[s]) assert.ok(LOT_STATES.includes(to), `${s} -> ${to}`);
    assert.ok(WALLET_STATUS[s], `sin estado de billetera para ${s}`);
  }
});

test('la recolección se despacha al 80 % de llenado', () => {
  assert.equal(shouldDispatchPickup({ fillRatio: 0.79 }), false);
  assert.equal(shouldDispatchPickup({ fillRatio: 0.8 }), true);
});

test('el ledger incluye ADVANCE y los tipos de cuenta', async () => {
  const { LEDGER_ENTRY_TYPES, LEDGER_ACCOUNT_KINDS, ZONE_MULTIPLIERS, ADVANCE_RATIO } = await import('../dist/index.js');
  assert.deepEqual([...LEDGER_ENTRY_TYPES], ['HOLD', 'ADVANCE', 'RELEASE', 'REVERSAL', 'PAYOUT']);
  assert.ok(LEDGER_ACCOUNT_KINDS.includes('EN_VALIDACION'));
  assert.equal(ZONE_MULTIPLIERS.CANO, 1.55);
  assert.equal(ADVANCE_RATIO, 0.6);
});

test('depositSigningPayload es canónico y estable', async () => {
  const { depositSigningPayload, MQTT_TOPICS } = await import('../dist/index.js');
  const p = depositSigningPayload({
    idempotencyKey: 'k1', nodeId: 'n1', accepted: true, polymer: 'PET', weightGrams: 0, capturedAt: '2026-01-01T00:00:00Z',
  });
  assert.equal(p, 'k1|n1|||1|PET|0|2026-01-01T00:00:00Z');
  assert.equal(MQTT_TOPICS.deposits('n1'), 'plastesoro/nodes/n1/deposits');
});
