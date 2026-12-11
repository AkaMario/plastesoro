import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const README_PATH = path.join(ROOT, 'README.md');
const START_MARKER = '<!-- AUTO-README:START -->';
const END_MARKER = '<!-- AUTO-README:END -->';

const MODULES = [
  {
    path: 'apps/web-b2b',
    description: 'Consola B2B, Mapa & Location Intelligence (Next.js)'
  },
  {
    path: 'apps/mobile-ops',
    description: 'App Usuario, Driver y Operario Punto 2 (PWA / Expo)'
  },
  {
    path: 'services/api',
    description: 'Backend Modular: FSM, Ledger Escrow y Batching (NestJS + PostgreSQL)'
  },
  {
    path: 'simulator/edge-bin-sim',
    description: 'Simulador Edge IoT de Garita Circular (1.60 m)'
  },
  {
    path: 'packages/contracts',
    description: 'Contratos TypeScript, eventos y tipos compartidos'
  },
  {
    path: 'docs',
    description: 'Blueprint técnico, modelo financiero, infografías y artefacto web'
  },
  {
    path: '.github/workflows',
    description: 'Automatización de PRs, README y vigilancia de `main`'
  }
];

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', '.next', 'build', 'out']);

function countFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return 0;
  const stat = fs.statSync(dirPath);
  if (!stat.isDirectory()) return 0;

  let total = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      total += countFiles(fullPath);
    } else if (entry.isFile()) {
      total += 1;
    }
  }
  return total;
}

function sanitizeCell(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

function extractClassification(body) {
  if (!body) return 'Sin clasificar';
  const match = String(body).match(
    /^- \[[xX]\] \*\*(Mantenimiento verificable|Cambio visible en producto|Alto riesgo)\*\*/m
  );
  return match ? match[1] : 'Sin clasificar';
}

function renderModulesSection() {
  const totalRepoFiles = countFiles(ROOT);
  const rows = MODULES.map((mod) => {
    const count = countFiles(path.join(ROOT, mod.path));
    const status =
      count > 0
        ? `🟢 Activo (${count} ${count === 1 ? 'archivo' : 'archivos'})`
        : '🟡 Planificado';
    return `| \`${mod.path}\` | ${mod.description} | ${status} |`;
  });

  return [
    '### Estado de módulos del monorepo',
    '',
    `Total de archivos rastreados en el repositorio: **${totalRepoFiles}**`,
    '',
    '| Módulo | Rol | Estado |',
    '| :--- | :--- | :--- |',
    ...rows
  ].join('\n');
}

function extractExistingHistory(currentBlock) {
  const heading = '### Historial automático de Pull Requests';
  const idx = currentBlock.indexOf(heading);
  if (idx === -1) return null;
  return currentBlock.slice(idx).trim();
}

function renderPullRequestsSection(currentBlock) {
  const token = process.env.GH_TOKEN;
  const repo = process.env.GITHUB_REPOSITORY;

  if (!token || !repo) {
    const preserved = extractExistingHistory(currentBlock);
    if (preserved) return preserved;
    return [
      '### Historial automático de Pull Requests',
      '',
      '| PR | Título | Autor | Tipo de cambio | Estado | Fecha |',
      '| :--- | :--- | :--- | :--- | :--- | :--- |',
      '| — | *Se actualiza automáticamente desde GitHub Actions en cada Pull Request* | — | — | — | — |'
    ].join('\n');
  }

  let pulls = [];
  try {
    const raw = execFileSync(
      'gh',
      ['api', `repos/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=15`],
      { encoding: 'utf8' }
    );
    pulls = JSON.parse(raw);
  } catch (err) {
    console.warn(`Aviso: no se pudo consultar la lista de PRs (${err.message}).`);
    const preserved = extractExistingHistory(currentBlock);
    if (preserved) return preserved;
  }

  const relevant = pulls.filter((pr) => pr.merged_at || pr.state === 'open').slice(0, 10);

  if (relevant.length === 0) {
    return [
      '### Historial automático de Pull Requests',
      '',
      '| PR | Título | Autor | Tipo de cambio | Estado | Fecha |',
      '| :--- | :--- | :--- | :--- | :--- | :--- |',
      '| — | *Sin Pull Requests registrados aún* | — | — | — | — |'
    ].join('\n');
  }

  const rows = relevant.map((pr) => {
    const prLink = `[#${pr.number}](${pr.html_url})`;
    const title = sanitizeCell(pr.title);
    const author = `@${sanitizeCell(pr.user?.login || 'desconocido')}`;
    const classification = extractClassification(pr.body);
    const state = pr.merged_at ? '🟣 Unido' : '🟢 Abierto';
    const date = String(pr.merged_at || pr.updated_at || '').slice(0, 10) || '—';
    return `| ${prLink} | ${title} | ${author} | ${classification} | ${state} | ${date} |`;
  });

  return [
    '### Historial automático de Pull Requests',
    '',
    '| PR | Título | Autor | Tipo de cambio | Estado | Fecha |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
    ...rows
  ].join('\n');
}

function main() {
  const isPreview = process.argv.includes('--preview');

  if (!fs.existsSync(README_PATH)) {
    throw new Error(`No se encontró README.md en ${README_PATH}`);
  }

  const readme = fs.readFileSync(README_PATH, 'utf8');
  const startIdx = readme.indexOf(START_MARKER);
  const endIdx = readme.indexOf(END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error(
      `README.md debe contener los marcadores ${START_MARKER} y ${END_MARKER}.`
    );
  }

  const currentBlock = readme.slice(startIdx + START_MARKER.length, endIdx);
  const modulesSection = renderModulesSection();
  const prSection = renderPullRequestsSection(currentBlock);

  if (isPreview) {
    process.stdout.write(
      `## Vista previa automática de README.md\n\n${modulesSection}\n\n${prSection}\n`
    );
    return;
  }

  const generatedBlock = [
    START_MARKER,
    '> *Sección actualizada automáticamente por `.github/workflows/actualizar-readme.yml` en cada Pull Request.*',
    '',
    modulesSection,
    '',
    prSection,
    END_MARKER
  ].join('\n');

  const updatedReadme =
    readme.slice(0, startIdx) + generatedBlock + readme.slice(endIdx + END_MARKER.length);

  if (updatedReadme !== readme) {
    fs.writeFileSync(README_PATH, updatedReadme, 'utf8');
    console.log('README.md actualizado correctamente.');
  } else {
    console.log('README.md ya está actualizado.');
  }
}

main();
