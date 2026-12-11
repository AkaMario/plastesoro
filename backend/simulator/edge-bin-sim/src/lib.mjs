// Lógica pura del simulador (sin red), para poder probarla.
import { createHmac, randomUUID } from 'node:crypto';
import { depositSigningPayload, POLYMERS } from '@plastesoro/contracts';

/** Llave HMAC de la caneca, derivada de la llave maestra (igual que la API). */
export function nodeKey(masterKey, nodeId) {
  return createHmac('sha256', masterKey).update(`node:${nodeId}`).digest();
}

/** Firma un DepositEvent con HMAC-SHA256 (hex) sobre depositSigningPayload. */
export function signDeposit(event, masterKey) {
  const signature = createHmac('sha256', nodeKey(masterKey, event.nodeId)).update(depositSigningPayload(event)).digest('hex');
  return { ...event, signature };
}

const REJECTIONS = ['METAL', 'LIQUIDO', 'VIDRIO', 'NO_APTO'];

/**
 * Simula lo que ve la cámara Edge AI: casi siempre un envase válido de algún polímero
 * de los bloques; a veces un objeto no apto que cierra la compuerta.
 */
export function randomDeposit({ nodeId, userId, polymers = ['PET', 'HDPE', 'PP'], rejectRate = 0.1, rand = Math.random, now = () => new Date() }) {
  const base = { idempotencyKey: `sim-${randomUUID()}`, nodeId, capturedAt: now().toISOString() };
  if (userId) base.userId = userId;
  if (rand() < rejectRate) {
    return { ...base, accepted: false, rejectionReason: REJECTIONS[Math.floor(rand() * REJECTIONS.length)] };
  }
  const valid = polymers.filter((p) => POLYMERS.includes(p));
  const polymer = valid[Math.floor(rand() * valid.length)] ?? 'PET';
  return { ...base, accepted: true, polymer, weightGrams: 200 + Math.floor(rand() * 1300) };
}

/** Telemetría a partir del estado de bloques que devuelve GET /nodes/:id. */
export function telemetryFrom(node, { batteryPct = 80, now = () => new Date() } = {}) {
  return {
    batteryPct,
    reportedAt: now().toISOString(),
    blocks: node.blocks.map((b) => ({ blockId: b.id, fillRatio: Math.min(1, Number(b.fill_ratio)), locked: b.locked })),
  };
}
