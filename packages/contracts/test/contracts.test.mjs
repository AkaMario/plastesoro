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
