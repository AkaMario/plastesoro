// Aplica migrations/*.sql en orden, una sola vez cada una (tabla schema_migrations).
// Uso: DATABASE_URL=... node scripts/migrate.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}

const client = new pg.Client({ connectionString: url, ssl: sslFor(url) });
await client.connect();
try {
  // Evita que dos procesos migren a la vez (p. ej. API y Worker arrancando juntos).
  await client.query('select pg_advisory_lock(hashtext($1))', ['plastesoro:migrate']);
  await client.query(`create table if not exists public.schema_migrations (
    version text primary key,
    applied_at timestamptz not null default now()
  )`);
  const { rows } = await client.query('select version from public.schema_migrations');
  const hechas = new Set(rows.map((r) => r.version));
  const archivos = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  let aplicadas = 0;
  for (const f of archivos) {
    if (hechas.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    await client.query('begin');
    try {
      await client.query(sql);
      await client.query('insert into public.schema_migrations(version) values ($1)', [f]);
      await client.query('commit');
      aplicadas++;
      console.log(`✓ ${f}`);
    } catch (err) {
      await client.query('rollback');
      console.error(`✗ ${f}: ${err.message}`);
      throw err;
    }
  }
  console.log(aplicadas ? `${aplicadas} migración(es) aplicada(s).` : 'Base de datos al día.');
} finally {
  await client.query('select pg_advisory_unlock(hashtext($1))', ['plastesoro:migrate']).catch(() => {});
  await client.end();
}

function sslFor(u) {
  if (process.env.PGSSLMODE === 'disable') return false;
  return /localhost|127\.0\.0\.1/.test(u) ? false : { rejectUnauthorized: false };
}
