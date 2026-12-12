// Crea en Supabase Auth una cuenta (correo + contraseña) por cada perfil del personal que aún no
// tiene login, y la vincula al perfil (users.auth_user_id). Idempotente: se puede correr de nuevo.
//
// Necesita en el entorno (o en .env): DATABASE_URL, SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.
// La service_role es solo para este script y el backend: nunca va al frontend.
//
// Las contraseñas se generan al azar y se guardan en usuarios-demo.local.txt (ignorado por git);
// no se imprimen en consola. Para regenerar la de alguien: --reset correo@dominio.
//
//   node --env-file=.env scripts/crear-usuarios-auth.mjs
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
for (const [k, v] of Object.entries({ DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY })) {
  if (!v) {
    console.error(`Falta ${k}`);
    process.exit(1);
  }
}
const reset = process.argv.includes('--reset') ? process.argv[process.argv.indexOf('--reset') + 1]?.toLowerCase() : null;
const archivo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'usuarios-demo.local.txt');
const base = SUPABASE_URL.replace(/\/+$/, '') + '/auth/v1/admin';
// Las llaves nuevas (sb_secret_…) no son JWT: van solo en apikey. Las heredadas (service_role JWT) también como Bearer.
const headers = { apikey: SUPABASE_SERVICE_ROLE_KEY, 'Content-Type': 'application/json' };
if (!SUPABASE_SERVICE_ROLE_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`;

/** Contraseña legible de 16 caracteres (sin letras ambiguas). */
const clave = () => {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(randomBytes(16), (b) => abc[b % abc.length]).join('');
};

async function buscarPorCorreo(email) {
  for (let page = 1; page < 20; page++) {
    const r = await fetch(`${base}/users?page=${page}&per_page=200`, { headers });
    if (!r.ok) throw new Error(`Supabase respondió ${r.status} al listar usuarios`);
    const { users } = await r.json();
    const u = users.find((x) => x.email?.toLowerCase() === email);
    if (u || users.length < 200) return u ?? null;
  }
  return null;
}

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: process.env.PGSSLMODE === 'disable' || /localhost|127\.0\.0\.1/.test(DATABASE_URL) ? false : { rejectUnauthorized: false },
});
await client.connect();
const nuevas = [];
try {
  const { rows } = await client.query(
    `select id, email, full_name, role, auth_user_id from users
      where email is not null and role not in ('CITIZEN', 'SYSTEM_NODE') order by role, email`,
  );
  for (const u of rows) {
    const email = u.email.toLowerCase();
    if (u.auth_user_id && reset !== email) {
      console.log(`· ${email} (${u.role}): ya tiene login`);
      continue;
    }
    const password = clave();
    let authId = u.auth_user_id;
    const existente = authId ? { id: authId } : await buscarPorCorreo(email);
    if (existente) {
      authId = existente.id;
      const r = await fetch(`${base}/users/${authId}`, { method: 'PUT', headers, body: JSON.stringify({ password, email_confirm: true }) });
      if (!r.ok) throw new Error(`No se pudo actualizar ${email}: ${r.status}`);
    } else {
      const r = await fetch(`${base}/users`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { full_name: u.full_name } }),
      });
      if (!r.ok) throw new Error(`No se pudo crear ${email}: ${r.status} ${await r.text()}`);
      authId = (await r.json()).id;
    }
    await client.query('begin');
    await client.query(`update users set auth_user_id = $2 where id = $1`, [u.id, authId]);
    await client.query(
      `insert into admin_actions (actor_user_id, actor_label, action, target_table, target_id, before, after)
       values (null, 'script:crear-usuarios-auth', 'AUTH_ACCOUNT_LINKED', 'users', $1, $2, $3)`,
      [u.id, JSON.stringify({ auth_user_id: u.auth_user_id }), JSON.stringify({ auth_user_id: authId })],
    );
    await client.query('commit');
    nuevas.push(`${u.role.padEnd(20)} ${email.padEnd(32)} ${password}`);
    console.log(`✓ ${email} (${u.role}): login listo`);
  }
} finally {
  await client.end();
}
if (nuevas.length) {
  const cabeza = fs.existsSync(archivo) ? '' : '# Cuentas demo de Plastesoro (NO subir a git). Rol, correo y contraseña.\n';
  fs.appendFileSync(archivo, cabeza + `\n# ${new Date().toISOString()}\n` + nuevas.join('\n') + '\n', { mode: 0o600 });
  console.log(`\nContraseñas guardadas en ${archivo}`);
}
