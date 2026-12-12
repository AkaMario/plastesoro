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
  // Solo se agregan tipos al final (cambios aditivos): los existentes no cambian de lugar.
  assert.deepEqual([...LEDGER_ENTRY_TYPES].slice(0, 7), ['HOLD', 'ADVANCE', 'RELEASE', 'REVERSAL', 'PAYOUT', 'PAYOUT_SETTLED', 'PAYOUT_REVERSAL']);
  assert.ok(LEDGER_ENTRY_TYPES.includes('RECEIPT_HOLD') && LEDGER_ENTRY_TYPES.includes('VOUCHER_REDEEMED'));
  assert.ok(LEDGER_ACCOUNT_KINDS.includes('RECIBOS_POR_PAGAR') && LEDGER_ACCOUNT_KINDS.includes('BONOS_POR_REDIMIR'));
  assert.ok(LEDGER_ACCOUNT_KINDS.includes('PAGOS_EN_TRANSITO'));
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

test('rachas: consecutivos, mismo día, salto con y sin congelador', async () => {
  const { computeStreak, displayedStreak, nextStreakMilestone } = await import('../dist/index.js');
  const days = (start, n) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, start + i)).toISOString().slice(0, 10));
  assert.equal(computeStreak(['2026-01-01', '2026-01-01', '2026-01-02']).currentDays, 2);
  const broken = computeStreak(['2026-01-01', '2026-01-02', '2026-01-04']);
  assert.equal(broken.currentDays, 1);
  assert.equal(broken.longestDays, 2);
  // 7 días ganan un congelador; un día perdido después se cubre.
  const frozen = computeStreak([...days(1, 7), '2026-01-09']);
  assert.deepEqual([frozen.currentDays, frozen.freezesAvailable, frozen.freezesUsed], [8, 0, 1]);
  // Dos días perdidos rompen aunque haya congelador.
  assert.equal(computeStreak([...days(1, 7), '2026-01-10']).currentDays, 1);
  // Máximo 2 congeladores.
  assert.equal(computeStreak(days(1, 28)).freezesAvailable, 2);
  // Visualización: vigente hoy, en riesgo ayer, rota si pasó más.
  const s = computeStreak(days(1, 3));
  assert.deepEqual(displayedStreak(s, '2026-01-03'), { days: 3, activeToday: true, atRisk: false });
  assert.deepEqual(displayedStreak(s, '2026-01-04'), { days: 3, activeToday: false, atRisk: true });
  assert.equal(displayedStreak(s, '2026-01-05').days, 0);
  assert.equal(nextStreakMilestone(3).days, 7);
  assert.equal(nextStreakMilestone(100), null);
});

test('rachas: el día se cuenta en hora de Colombia (medianoche)', async () => {
  const { streakDay } = await import('../dist/index.js');
  assert.equal(streakDay('2026-01-02T04:30:00Z'), '2026-01-01'); // 23:30 del 1 en Bogotá
  assert.equal(streakDay('2026-01-02T05:30:00Z'), '2026-01-02'); // 00:30 del 2 en Bogotá
});

test('la disputa se resuelve con reinspección y los retiros tienen ciclo cerrado', async () => {
  const { canTransition, PAYOUT_TRANSITIONS, ROLES } = await import('../dist/index.js');
  assert.ok(canTransition('DISPUTED', 'AUDITED_APPROVED'));
  assert.ok(canTransition('DISPUTED', 'REJECTED'));
  assert.ok(!canTransition('DISPUTED', 'SETTLED'));
  assert.deepEqual([...PAYOUT_TRANSITIONS.PAID], []);
  assert.ok(PAYOUT_TRANSITIONS.PROCESSING.includes('FAILED'));
  assert.ok(ROLES.includes('PLATFORM_ADMIN'));
});

test('códigos de recibo y bono: formato corto y sin letras ambiguas', async () => {
  const { formatReceiptCode, RECEIPT_CODE_REGEX, RECEIPT_TTL_DAYS, ROLES } = await import('../dist/index.js');
  const r = formatReceiptCode('R', new Uint8Array([0, 1, 2, 3, 250, 251, 252, 253]));
  assert.match(r, RECEIPT_CODE_REGEX);
  assert.match(formatReceiptCode('B', new Uint8Array(8).fill(31)), /^B-ZZZZ-ZZZZ$/);
  assert.equal(RECEIPT_CODE_REGEX.test('R-0O1I-AAAA'), false);
  assert.equal(RECEIPT_TTL_DAYS, 20);
  assert.ok(ROLES.includes('REDEMPTION_CASHIER') && ROLES.includes('MERCHANT'));
});
