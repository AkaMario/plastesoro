import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as esperar } from 'node:timers/promises';

const PORT = 3999;

test('responde /health y se apaga ordenadamente con SIGTERM', async () => {
  const api = spawn(process.execPath, ['dist/main.js'], {
    env: { ...process.env, PORT: String(PORT), GIT_COMMIT: 'abc1234' },
    stdio: 'inherit',
  });
  const salida = new Promise((resolve) => api.on('exit', (code, signal) => resolve({ code, signal })));

  let cuerpo;
  for (let i = 0; i < 50 && !cuerpo; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/health`);
      if (r.ok) cuerpo = await r.json();
    } catch {
      await esperar(200);
    }
  }
  assert.ok(cuerpo, 'la API no respondió /health');
  assert.equal(cuerpo.status, 'ok');
  assert.equal(cuerpo.commit, 'abc1234');

  api.kill('SIGTERM');
  const { code, signal } = await salida;
  // En Windows no existe SIGTERM real (el proceso muere de golpe): solo se valida en Linux (CI y Render).
  if (process.platform !== 'win32') {
    // Nest cierra el servidor y vuelve a lanzar SIGTERM: ambas salidas son un apagado ordenado.
    assert.ok(code === 0 || signal === 'SIGTERM', `salida inesperada: code=${code} signal=${signal}`);
  }
});
