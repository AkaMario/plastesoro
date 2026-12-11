// Decide qué módulos del monorepo valida el CI.
//
// Un módulo es cualquier carpeta apps/*, services/*, simulator/* o packages/* con package.json.
// - En push a main o ejecución manual: todos los módulos.
// - En un Pull Request: solo los módulos que el PR toca. Si cambia algo compartido
//   (.github/, scripts/ o packages/contracts/), se validan todos.
//
// Uso: node scripts/ci-modulos.mjs [--base <ref>] [--todos]
// Escribe en $GITHUB_OUTPUT: modulos (JSON, sin services/api) y api (true/false).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const GRUPOS = ['apps', 'services', 'simulator', 'packages'];
const COMPARTIDO = /^(\.github\/|scripts\/|packages\/contracts\/)/;
const API = 'services/api';

const args = process.argv.slice(2);
const todos = args.includes('--todos');
const iBase = args.indexOf('--base');
const base = iBase >= 0 ? args[iBase + 1] : '';

function modulosExistentes() {
  const lista = [];
  for (const grupo of GRUPOS) {
    if (!fs.existsSync(grupo)) continue;
    for (const e of fs.readdirSync(grupo, { withFileTypes: true })) {
      if (e.isDirectory() && fs.existsSync(path.join(grupo, e.name, 'package.json'))) {
        lista.push(`${grupo}/${e.name}`);
      }
    }
  }
  return lista.sort();
}

function archivosCambiados() {
  const out = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' });
  return out.split('\n').map((l) => l.trim()).filter(Boolean);
}

const existentes = modulosExistentes();
let elegidos;
if (todos || !base) {
  elegidos = existentes;
  console.log('Validando todos los módulos.');
} else {
  const cambiados = archivosCambiados();
  if (cambiados.some((f) => COMPARTIDO.test(f))) {
    elegidos = existentes;
    console.log('Cambió algo compartido (.github/, scripts/ o packages/contracts/): se validan todos los módulos.');
  } else {
    elegidos = existentes.filter((m) => cambiados.some((f) => f.startsWith(`${m}/`)));
  }
}

const api = elegidos.includes(API);
const modulos = elegidos.filter((m) => m !== API);
console.log(`Módulos existentes: ${existentes.join(', ') || '(ninguno)'}`);
console.log(`A validar: ${elegidos.join(', ') || '(ninguno)'}`);

if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `modulos=${JSON.stringify(modulos)}\napi=${api}\n`);
} else {
  console.log(JSON.stringify({ modulos, api }));
}
