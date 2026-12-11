// Carga los datos semilla de Cartagena (idempotente: se puede correr varias veces).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'seeds', 'cartagena.sql');
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}
const client = new pg.Client({
  connectionString: url,
  ssl: process.env.PGSSLMODE === 'disable' || /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false },
});
await client.connect();
try {
  await client.query('begin');
  await client.query(fs.readFileSync(file, 'utf8'));
  await client.query('commit');
  const { rows } = await client.query(
    `select (select count(*) from zones)::int zonas, (select count(*) from nodes)::int nodos,
            (select count(*) from node_blocks)::int bloques, (select count(*) from users)::int usuarios`,
  );
  console.log('Semillas de Cartagena cargadas:', rows[0]);
} catch (err) {
  await client.query('rollback');
  throw err;
} finally {
  await client.end();
}
