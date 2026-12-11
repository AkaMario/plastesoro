// Verifica la conexión a la base (DATABASE_URL) sin escribir nada.
// Uso: npm run db:check
import pg from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Falta DATABASE_URL');
  process.exit(1);
}
if (url.includes('[TU-PASSWORD]')) {
  console.error('DATABASE_URL todavía tiene el marcador [TU-PASSWORD]: pon la contraseña en .env');
  process.exit(1);
}
const local = /localhost|127\.0\.0\.1/.test(url);
const client = new pg.Client({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
try {
  await client.connect();
  const v = await client.query(
    `select current_database() as db, current_user as usuario, split_part(version(), ' ', 2) as postgres,
            to_regclass('public.schema_migrations') is not null as tiene_migraciones`,
  );
  console.log('Conexión OK:', v.rows[0]);
  if (v.rows[0].tiene_migraciones) {
    const m = await client.query('select version, applied_at from public.schema_migrations order by version');
    console.log('Migraciones aplicadas:', m.rows.map((r) => r.version).join(', ') || '(ninguna)');
  } else {
    console.log('Aún no existe public.schema_migrations: corre npm run migrate.');
  }
} catch (err) {
  console.error('No se pudo conectar:', err.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
}
