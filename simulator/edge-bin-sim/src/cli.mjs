#!/usr/bin/env node
// Simulador de una Garita Circular.
//
//   node src/cli.mjs --node <uuid> [--user <uuid>] [--count 10] [--interval 1000]
//                    [--mode http|mqtt] [--api http://localhost:3000] [--mqtt mqtt://localhost:1883]
//
// Con --user simula que esa persona escanea el QR (abre sesión) y los depósitos no llevan userId.
// Con AUTH_ENABLED=true en la API el escaneo lo hace la app (JWT de la persona): usa --user-in-deposit
// para mandar el userId dentro del depósito. Toda petición va firmada con HMAC de la caneca.
// La llave maestra se toma de NODE_HMAC_MASTER_KEY (misma que la API; solo para desarrollo).
import { parseArgs } from 'node:util';
import { MQTT_TOPICS } from '@plastesoro/contracts';
import { nodeRequestHeaders, randomDeposit, signDeposit, telemetryFrom } from './lib.mjs';

const { values: o } = parseArgs({
  options: {
    node: { type: 'string' },
    user: { type: 'string' },
    count: { type: 'string', default: '10' },
    interval: { type: 'string', default: '1000' },
    mode: { type: 'string', default: 'http' },
    api: { type: 'string', default: process.env.API_URL ?? 'http://localhost:3000' },
    mqtt: { type: 'string', default: process.env.MQTT_URL ?? 'mqtt://localhost:1883' },
    'reject-rate': { type: 'string', default: '0.1' },
    'user-in-deposit': { type: 'boolean', default: false },
  },
});
if (!o.node) {
  console.error('Falta --node <uuid del nodo>');
  process.exit(1);
}
const master = process.env.NODE_HMAC_MASTER_KEY || 'dev-node-master-key-cambiar';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function http(method, path, body) {
  const raw = body ? JSON.stringify(body) : '';
  const headers = { 'content-type': 'application/json', ...nodeRequestHeaders(master, o.node, method, path, raw) };
  const res = await fetch(o.api + path, { method, headers, body: body ? raw : undefined });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(data)}`);
  return data;
}

let node = await http('GET', `/nodes/${o.node}`);
console.log(`Garita ${node.code} (${node.zone_name ?? 'sin zona'}, ×${node.zone_multiplier}) con ${node.blocks.length} bloques`);

if (o.user && !o['user-in-deposit']) {
  const qr = await http('GET', `/nodes/${o.node}/qr`);
  const s = await http('POST', '/nodes/qr/claim', { token: qr.token, userId: o.user });
  console.log(`QR escaneado: sesión ${s.id} hasta ${s.expires_at}`);
}

let client;
if (o.mode === 'mqtt') {
  const mqtt = (await import('mqtt')).default;
  client = await mqtt.connectAsync(o.mqtt, { username: process.env.MQTT_USERNAME, password: process.env.MQTT_PASSWORD });
  await client.subscribeAsync(MQTT_TOPICS.commands(o.node));
  client.on('message', (_t, m) => console.log('  ← comando', m.toString()));
}

const polymers = [...new Set(node.blocks.map((b) => b.polymer).filter(Boolean))];
for (let i = 0; i < Number(o.count); i++) {
  const e = signDeposit(randomDeposit({ nodeId: o.node, userId: o['user-in-deposit'] ? o.user : undefined, polymers, rejectRate: Number(o['reject-rate']) }), master);
  if (client) {
    await client.publishAsync(MQTT_TOPICS.deposits(o.node), JSON.stringify(e), { qos: 1 });
    console.log(`→ MQTT depósito ${e.accepted ? `${e.polymer} ${e.weightGrams} g` : `rechazado (${e.rejectionReason})`}`);
  } else {
    const r = await http('POST', '/deposits', e);
    console.log(`→ depósito ${e.accepted ? `${e.polymer} ${e.weightGrams} g = ${r.deposit.value_cop} COP` : `rechazado (${e.rejectionReason})`}${r.lotSealed ? ' · LOTE SELLADO' : ''}`);
  }
  if (i % 3 === 2) {
    node = await http('GET', `/nodes/${o.node}`);
    const t = telemetryFrom(node, { batteryPct: 70 + Math.round(Math.random() * 30) });
    if (client) await client.publishAsync(MQTT_TOPICS.telemetry(o.node), JSON.stringify(t), { qos: 0 });
    else await http('POST', `/nodes/${o.node}/telemetry`, t);
    console.log(`→ telemetría: ${t.blocks.map((b) => `${Math.round(b.fillRatio * 100)}%${b.locked ? '🔒' : ''}`).join(' ')}`);
  }
  await sleep(Number(o.interval));
}
await client?.endAsync();
