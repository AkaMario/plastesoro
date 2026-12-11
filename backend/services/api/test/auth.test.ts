import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';

type CryptoKey = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
import { nodeRequestSigningPayload } from '../src/common/auth.service.js';
import { deposit, expectStatus, randomBase, startApi, type Api } from './helpers.js';

// Supabase falso: sirve el JWKS en /auth/v1/.well-known/jwks.json como el proyecto real.
let api: Api;
let jwksServer: http.Server;
let issuer = '';
let privateKey: CryptoKey;
let otherKey: CryptoKey;
const HS_SECRET = 'secreto-hs256-de-prueba-con-mas-de-32-caracteres';
const MASTER = 'llave-maestra-canecas-prueba';

async function token(sub: string, opts: { key?: CryptoKey; aud?: string; exp?: string; claims?: object; hs?: boolean } = {}) {
  const jwt = new SignJWT({ role: 'authenticated', email: `${sub.slice(0, 8)}@prueba.co`, ...opts.claims })
    .setSubject(sub)
    .setIssuer(issuer)
    .setAudience(opts.aud ?? 'authenticated')
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '10m');
  if (opts.hs) return jwt.setProtectedHeader({ alg: 'HS256' }).sign(new TextEncoder().encode(HS_SECRET));
  return jwt.setProtectedHeader({ alg: 'ES256', kid: opts.key === otherKey ? 'otra' : 'prueba' }).sign(opts.key ?? privateKey);
}

const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

/** Inserta un perfil vinculado a un usuario de Supabase directamente en la base (como haría el admin). */
async function profile(role: string, orgId: string | null = null) {
  const sub = randomUUID();
  const r = await api.pool.query(
    `insert into users (role, full_name, organization_id, auth_user_id, verified, trust_score) values ($1, $2, $3, $4, true, 80) returning id`,
    [role, `${role} ${sub.slice(0, 6)}`, orgId, sub],
  );
  return { id: r.rows[0].id as string, sub, h: bearer(await token(sub)) };
}

function nodeHeaders(nodeId: string, method: string, path: string, body?: unknown, ts = Date.now()) {
  const key = createHmac('sha256', MASTER).update(`node:${nodeId}`).digest();
  const raw = body === undefined ? '' : JSON.stringify(body);
  const sig = createHmac('sha256', key).update(nodeRequestSigningPayload(method, path, String(ts), raw)).digest('hex');
  return { 'x-node-id': nodeId, 'x-node-timestamp': String(ts), 'x-node-signature': sig };
}

before(async () => {
  const kp = await generateKeyPair('ES256', { extractable: true });
  privateKey = kp.privateKey;
  otherKey = (await generateKeyPair('ES256')).privateKey;
  const jwk: JWK = { ...(await exportJWK(kp.publicKey)), kid: 'prueba', alg: 'ES256', use: 'sig' };
  jwksServer = http.createServer((req, res) => {
    if (req.url === '/auth/v1/.well-known/jwks.json') {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ keys: [jwk] }));
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  await new Promise<void>((r) => jwksServer.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(jwksServer.address() as AddressInfo).port}`;
  issuer = `${url}/auth/v1`;
  api = await startApi({ AUTH_ENABLED: 'true', SUPABASE_URL: url, SUPABASE_JWT_SECRET: HS_SECRET, NODE_HMAC_MASTER_KEY: MASTER });
});
after(async () => {
  await api?.close();
  jwksServer?.close();
});

test('sin token: 401; rutas públicas siguen abiertas', async () => {
  expectStatus(await api.call('GET', '/users'), 401, 'sin token');
  expectStatus(await api.call('GET', '/health'), 200, 'health público');
  expectStatus(await api.call('GET', '/streaks/milestones'), 200, 'hitos públicos');
  const h = expectStatus(await api.call('GET', '/health'), 200, 'health');
  assert.equal(h.auth, 'enabled');
  assert.deepEqual(h.payouts, { provider: 'SANDBOX', live: false });
});

test('JWT: firma, audiencia y expiración se verifican contra el JWKS; HS256 heredado opcional', async () => {
  const sub = randomUUID();
  expectStatus(await api.call('GET', '/auth/me', undefined, bearer(await token(sub, { key: otherKey }))), 401, 'llave ajena');
  expectStatus(await api.call('GET', '/auth/me', undefined, bearer(await token(sub, { aud: 'anon' }))), 401, 'audiencia');
  expectStatus(await api.call('GET', '/auth/me', undefined, bearer(await token(sub, { exp: '-1m' }))), 401, 'vencido');
  expectStatus(await api.call('GET', '/auth/me', undefined, bearer('no.es.jwt')), 401, 'basura');
  const me = expectStatus(await api.call('GET', '/auth/me', undefined, bearer(await token(sub, { hs: true }))), 200, 'hs256');
  assert.equal(me.linked, false);
});

test('primer login: sin perfil 403; POST /auth/link crea CITIZEN; el rol no sale del token', async () => {
  const sub = randomUUID();
  // Aunque el token diga otro rol en app_metadata, el perfil nace CITIZEN.
  const h = bearer(await token(sub, { claims: { app_metadata: { role: 'PLATFORM_ADMIN' }, user_metadata: { full_name: 'Ana Supabase' } } }));
  expectStatus(await api.call('GET', '/users/' + randomUUID()), 401, 'sin token');
  expectStatus(await api.call('GET', `/deposits`, undefined, h), 403, 'sin perfil');
  const l = expectStatus(await api.call('POST', '/auth/link', {}, h), 201, 'link');
  assert.equal(l.created, true);
  assert.equal(l.user.role, 'CITIZEN');
  assert.equal(l.user.full_name, 'Ana Supabase');
  assert.equal(l.user.auth_user_id, sub);
  const again = expectStatus(await api.call('POST', '/auth/link', {}, h), 201, 'link repetido');
  assert.equal(again.created, false);
  assert.equal(again.user.id, l.user.id);
  const me = expectStatus(await api.call('GET', '/auth/me', undefined, h), 200, 'me');
  assert.equal(me.linked, true);
  // Escalar privilegios por PATCH: prohibido.
  expectStatus(await api.call('PATCH', `/users/${l.user.id}`, { role: 'PLATFORM_ADMIN' }, h), 403, 'auto-ascenso');
  expectStatus(await api.call('PATCH', `/users/${l.user.id}`, { trustScore: 100 }, h), 403, 'auto-trust');
  expectStatus(await api.call('PATCH', `/users/${l.user.id}`, { phone: '+573009998877' }, h), 200, 'editar teléfono propio');
});

test('RBAC y dueño del recurso: ciudadano, B2B por organización y PLATFORM_ADMIN', async () => {
  const admin = await profile('PLATFORM_ADMIN');
  const orgA = expectStatus(await api.call('POST', '/organizations', { name: `Org A ${randomUUID().slice(0, 6)}` }, admin.h), 201, 'org A');
  const orgB = expectStatus(await api.call('POST', '/organizations', { name: `Org B ${randomUUID().slice(0, 6)}` }, admin.h), 201, 'org B');
  const ana = await profile('CITIZEN');
  const luis = await profile('CITIZEN');
  const b2bA = await profile('B2B_ADMIN', orgA.id);

  // Ciudadano: solo lo suyo.
  expectStatus(await api.call('GET', `/users/${ana.id}/wallet`, undefined, ana.h), 200, 'mi billetera');
  expectStatus(await api.call('GET', `/users/${luis.id}/wallet`, undefined, ana.h), 403, 'billetera ajena');
  expectStatus(await api.call('GET', `/users/${luis.id}/notifications`, undefined, ana.h), 403, 'bandeja ajena');
  expectStatus(await api.call('POST', '/organizations', { name: 'No' }, ana.h), 403, 'ciudadano crea org');
  expectStatus(await api.call('GET', '/lots', undefined, ana.h), 403, 'ciudadano lista lotes');

  // B2B: solo su organización.
  expectStatus(await api.call('GET', `/billing/organizations/${orgA.id}/summary`, undefined, b2bA.h), 200, 'mi facturación');
  expectStatus(await api.call('GET', `/billing/organizations/${orgB.id}/summary`, undefined, b2bA.h), 403, 'facturación ajena');
  expectStatus(await api.call('PATCH', `/organizations/${orgB.id}`, { name: 'Hackeada' }, b2bA.h), 403, 'editar org ajena');
  const orgs = expectStatus(await api.call('GET', '/organizations', undefined, b2bA.h), 200, 'mis orgs');
  assert.deepEqual(orgs.map((o: any) => o.id), [orgA.id]);
  const base = randomBase();
  expectStatus(await api.call('POST', '/nodes', { code: `X-${randomUUID().slice(0, 6)}`, name: 'Ajeno', organizationId: orgB.id, ...base }, b2bA.h), 403, 'nodo en org ajena');
  // B2B crea un driver: queda en su organización aunque pida otra.
  const drv = expectStatus(await api.call('POST', '/users', { role: 'DRIVER', fullName: 'Driver A', organizationId: orgB.id }, b2bA.h), 201, 'driver');
  assert.equal(drv.organization_id, orgA.id);
  expectStatus(await api.call('POST', '/users', { role: 'PLATFORM_ADMIN', fullName: 'Yo' }, b2bA.h), 403, 'B2B crea admin');

  // Auditoría: el actor es el usuario autenticado.
  const a = await api.pool.query(`select actor_user_id, actor_label from admin_actions where target_id = $1 and action = 'organization.create'`, [orgA.id]);
  assert.equal(a.rows[0].actor_user_id, admin.id);
  assert.equal(a.rows[0].actor_label, `user:${admin.id}`);
});

test('canecas: HMAC por petición, sin JWT, una sola vez y solo para su propio nodo', async () => {
  const admin = await profile('PLATFORM_ADMIN');
  const org = expectStatus(await api.call('POST', '/organizations', { name: `Org N ${randomUUID().slice(0, 6)}` }, admin.h), 201, 'org');
  const mk = async () => {
    const n = expectStatus(await api.call('POST', '/nodes', { code: `N-${randomUUID().slice(0, 6)}`, name: 'Nodo', organizationId: org.id, ...randomBase() }, admin.h), 201, 'nodo');
    return expectStatus(await api.call('POST', `/nodes/${n.id}/activate`, undefined, admin.h), 201, 'activar');
  };
  const n1 = await mk();
  const n2 = await mk();
  const path = `/nodes/${n1.id}/qr`;
  const h = nodeHeaders(n1.id, 'GET', path);
  expectStatus(await api.call('GET', path, undefined, h), 200, 'qr firmado');
  expectStatus(await api.call('GET', path, undefined, h), 401, 'firma repetida');
  expectStatus(await api.call('GET', `/nodes/${n1.id}`, undefined, nodeHeaders(n1.id, 'GET', `/nodes/${n1.id}`)), 200, 'la caneca lee su configuración');
  expectStatus(await api.call('GET', `/nodes/${n2.id}/qr`, undefined, nodeHeaders(n1.id, 'GET', `/nodes/${n2.id}/qr`)), 403, 'otro nodo');
  expectStatus(await api.call('GET', path, undefined, nodeHeaders(n1.id, 'GET', path, undefined, Date.now() - 3_600_000)), 401, 'reloj viejo');
  const bad = { ...nodeHeaders(n1.id, 'GET', path), 'x-node-signature': '0'.repeat(64) };
  expectStatus(await api.call('GET', path, undefined, bad), 401, 'firma falsa');
  expectStatus(await api.call('GET', '/users', undefined, nodeHeaders(n1.id, 'GET', '/users')), 403, 'nodo en ruta de personas');

  // Depósito firmado por la caneca correcta; un ciudadano no puede registrar depósitos.
  const ana = await profile('CITIZEN');
  const e = deposit(n1.id, { userId: ana.id, weightGrams: 500 });
  expectStatus(await api.call('POST', '/deposits', e, nodeHeaders(n1.id, 'POST', '/deposits', e)), 201, 'depósito');
  const e2 = deposit(n1.id, { userId: ana.id });
  expectStatus(await api.call('POST', '/deposits', e2, nodeHeaders(n2.id, 'POST', '/deposits', e2)), 403, 'depósito de otro nodo');
  expectStatus(await api.call('POST', '/deposits', e2, ana.h), 403, 'ciudadano deposita');
  const mine = expectStatus(await api.call('GET', '/deposits', undefined, ana.h), 200, 'mis depósitos');
  assert.ok(mine.length >= 1 && mine.every((d: any) => d.user_id === ana.id));
});
