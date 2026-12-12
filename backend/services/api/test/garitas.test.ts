import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { deposit, expectStatus, north, scenario, startApi, type Api } from './helpers.js';

let api: Api;
before(async () => {
  api = await startApi();
});
after(async () => api?.close());

test('mover una garita: recalcula la zona y queda en la bitácora con la distancia', async () => {
  const s = await scenario(api);
  assert.equal(s.node.zone_id, s.zone.id);

  // 3 km al norte: fuera del polígono de la zona (±0,01°) → sin zona
  const lejos = north(s.base, 3000);
  const fuera = expectStatus(await api.call('PATCH', `/nodes/${s.node.id}`, { ...lejos, reason: 'Prueba fuera de zona' }), 200, 'mover fuera');
  assert.equal(fuera.zone_id, null);
  assert.ok(Math.abs(fuera.lat - lejos.lat) < 1e-6);

  // de vuelta dentro de la zona y con nombre nuevo
  const cerca = north(s.base, 200);
  const dentro = expectStatus(await api.call('PATCH', `/nodes/${s.node.id}`, { ...cerca, name: 'Garita del parque' }), 200, 'mover dentro');
  assert.equal(dentro.zone_id, s.zone.id);
  assert.equal(dentro.name, 'Garita del parque');

  const log = (await api.pool.query(
    `select action, after from admin_actions where target_table = 'nodes' and target_id = $1 and action = 'node.relocate' order by id`,
    [s.node.id],
  )).rows;
  assert.equal(log.length, 2);
  assert.ok(Math.abs(log[0].after.movedMeters - 3000) < 30, `movió ${log[0].after.movedMeters} m`);
  assert.equal(log[0].after.reason, 'Prueba fuera de zona');
});

test('mover una garita: valida el cuerpo y se bloquea con una recolección pendiente', async () => {
  const s = await scenario(api);
  expectStatus(await api.call('PATCH', `/nodes/${s.node.id}`, { lat: s.base.lat }), 400, 'solo lat');
  expectStatus(await api.call('PATCH', `/nodes/${s.node.id}`, {}), 400, 'vacío');

  // bloque sellado → orden de recolección pendiente
  expectStatus(await api.call('POST', '/deposits', deposit(s.node.id, { userId: s.ana.id, weightGrams: 8500 })), 201, 'depósito');
  expectStatus(await api.call('PATCH', `/nodes/${s.node.id}`, north(s.base, 500)), 409, 'mover con recolección');
  // renombrar sí se puede
  const r = expectStatus(await api.call('PATCH', `/nodes/${s.node.id}`, { name: 'Nombre nuevo' }), 200, 'renombrar');
  assert.equal(r.name, 'Nombre nuevo');
  assert.ok(Math.abs(r.lat - s.base.lat) < 1e-6);
});
