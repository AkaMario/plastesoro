import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { expectStatus, startApi } from './helpers.js';
let api;
before(async () => {
    api = await startApi();
});
after(async () => api?.close());
test('OpenAPI en /docs/openapi.json documenta todos los endpoints', async () => {
    const doc = expectStatus(await api.call('GET', '/docs/openapi.json'), 200, 'openapi');
    assert.equal(doc.info.title, 'Plastesoro API');
    const ops = Object.entries(doc.paths).flatMap(([p, item]) => Object.entries(item).map(([m, op]) => ({ id: `${m} ${p}`, op })));
    assert.ok(ops.length >= 60, `solo ${ops.length} operaciones`);
    const sinResumen = ops.filter((o) => !o.op.summary).map((o) => o.id);
    assert.deepEqual(sinResumen, [], 'endpoints sin resumen en src/openapi.ts');
    const postSinCuerpo = ops
        .filter((o) => o.id.startsWith('post ') && !o.op.requestBody)
        .map((o) => o.id)
        .filter((id) => !/activate|settle|cancel|recompute|read|resolve|retry/.test(id));
    assert.deepEqual(postSinCuerpo, [], 'POST sin ejemplo de cuerpo');
    const ui = await fetch((await api.app.getUrl()).replace('[::1]', '127.0.0.1') + '/docs');
    assert.equal(ui.status, 200);
});
//# sourceMappingURL=docs.test.js.map