import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { depositSigningPayload, type DepositEvent } from '@plastesoro/contracts';
import { createHmac, randomUUID } from 'node:crypto';
import pg from 'pg';

process.env.DATABASE_URL ??= 'postgresql://plastesoro:plastesoro@localhost:5432/plastesoro_test';

export interface Api {
  app: INestApplication;
  pool: pg.Pool;
  call: (method: string, path: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any; headers: Headers }>;
  close: () => Promise<void>;
}

/** Levanta la API en un puerto libre, sin Redis ni MQTT (cola en línea). */
export async function startApi(env: Record<string, string> = {}): Promise<Api> {
  Object.assign(process.env, { AUTH_ENABLED: 'false', REDIS_URL: '', MQTT_URL: '', NODE_ENV: 'test', PAYOUT_PROVIDER: 'SANDBOX', PAYOUT_MIN_COP: '1000', PAYOUT_SANDBOX_AUTO_COMPLETE: 'false' }, env);
  const { createApp } = await import('../src/bootstrap.js');
  const app = await createApp({ logger: false });
  await app.listen(0, '127.0.0.1');
  const base = (await app.getUrl()).replace('[::1]', '127.0.0.1');
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  return {
    app,
    pool,
    async call(method, path, body, headers = {}) {
      const res = await fetch(base + path, {
        method,
        headers: { 'content-type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
    },
    async close() {
      await pool.end();
      await app.close();
    },
  };
}

export function expectStatus(r: { status: number; body: any }, status: number, what: string) {
  if (r.status !== status) throw new Error(`${what}: esperaba ${status}, llegó ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}

/** Firma un depósito igual que la caneca: HMAC(HMAC(master, "node:<id>"), payload). */
export function signDeposit(e: DepositEvent, master = process.env.NODE_HMAC_MASTER_KEY || 'dev-node-master-key-cambiar'): DepositEvent {
  const key = createHmac('sha256', master).update(`node:${e.nodeId}`).digest();
  return { ...e, signature: createHmac('sha256', key).update(depositSigningPayload(e)).digest('hex') };
}

/** Punto aleatorio lejos de Cartagena y de otras corridas, para aislar el batching geoespacial. */
export function randomBase() {
  return { lat: -45 + Math.random() * 30, lng: -170 + Math.random() * 120 };
}

/** Desplaza un punto ~metros hacia el norte. */
export const north = (p: { lat: number; lng: number }, m: number) => ({ lat: p.lat + m / 111_320, lng: p.lng });

export interface Scenario {
  org: any; zone: any; node: any; ana: any; luis: any; driver: any; validator: any; base: { lat: number; lng: number };
}

/** Organización, zona tipo caño (×1.55), nodo activo de 3 bloques de 10 kg, usuarios y un driver cerca. */
export async function scenario(api: Api, opts: { capacityG?: number; ownFleet?: boolean; withDriver?: boolean } = {}): Promise<Scenario> {
  const tag = randomUUID().slice(0, 8);
  const base = randomBase();
  const d = 0.01;
  const org = expectStatus(await api.call('POST', '/organizations', { name: `Org ${tag}`, pricePerKgCop: 2000, usesOwnFleet: !!opts.ownFleet }), 201, 'org');
  const zone = expectStatus(
    await api.call('POST', '/geo/zones', {
      name: `Caño ${tag}`,
      kind: 'CANO',
      area: { type: 'Polygon', coordinates: [[[base.lng - d, base.lat - d], [base.lng + d, base.lat - d], [base.lng + d, base.lat + d], [base.lng - d, base.lat + d], [base.lng - d, base.lat - d]]] },
    }),
    201,
    'zona',
  );
  const user = async (b: object) => expectStatus(await api.call('POST', '/users', b), 201, 'usuario');
  const ana = await user({ role: 'CITIZEN', fullName: `Ana ${tag}`, verified: true, trustScore: 80 });
  const luis = await user({ role: 'CITIZEN', fullName: `Luis ${tag}`, trustScore: 50 });
  const near = north(base, 600);
  const driver = await user({ role: 'DRIVER', fullName: `Driver ${tag}`, verified: true, available: opts.withDriver !== false, ...near });
  const validator = await user({ role: 'VALIDATOR_P2', fullName: `Punto2 ${tag}` });
  const cap = opts.capacityG ?? 10000;
  let node = expectStatus(
    await api.call('POST', '/nodes', {
      code: `T-${tag}`, name: `Nodo ${tag}`, organizationId: org.id, ...base,
      blocks: [{ level: 1, polymer: 'PET', capacityG: cap }, { level: 2, polymer: 'HDPE', capacityG: cap }, { level: 3, polymer: 'PP', capacityG: cap }],
    }),
    201,
    'nodo',
  );
  node = expectStatus(await api.call('POST', `/nodes/${node.id}/activate`), 201, 'activar');
  return { org, zone, node, ana, luis, driver, validator, base };
}

export function deposit(nodeId: string, b: Partial<DepositEvent> = {}): DepositEvent {
  return {
    idempotencyKey: `dep-${randomUUID()}`,
    nodeId,
    accepted: true,
    polymer: 'PET',
    weightGrams: 1000,
    capturedAt: new Date().toISOString(),
    ...b,
  };
}

/** Abre sesión QR del usuario en el nodo. */
export async function openSession(api: Api, nodeId: string, userId: string) {
  const qr = expectStatus(await api.call('GET', `/nodes/${nodeId}/qr`), 200, 'qr');
  return expectStatus(await api.call('POST', '/nodes/qr/claim', { token: qr.token, userId }), 201, 'claim');
}

/** Suma de asientos de un lote por tipo de cuenta de la plataforma. */
export async function lotPostingSum(api: Api, lotId: string) {
  const r = await api.pool.query(
    `select coalesce(sum(p.amount_cop), 0)::bigint as total,
            coalesce(sum(p.amount_cop) filter (where a.kind = 'ESCROW_FONDEO'), 0)::bigint as escrow
       from ledger_transactions t join ledger_postings p on p.transaction_id = t.id join accounts a on a.id = p.account_id
      where t.lot_id = $1`,
    [lotId],
  );
  return { total: Number(r.rows[0].total), escrow: Number(r.rows[0].escrow) };
}

/** Cédula aleatoria de 10 dígitos (única por corrida). */
export const randomCedula = () => String(1_000_000_000 + Math.floor(Math.random() * 8_999_999_999));

/** KYC aprobado + medio de pago Nequi del mismo titular. Devuelve el id del medio. */
export async function payoutReady(api: Api, userId: string, opts: { phone?: string; headers?: Record<string, string>; adminHeaders?: Record<string, string> } = {}) {
  const cedula = randomCedula();
  const v = expectStatus(
    await api.call('POST', `/users/${userId}/verifications`, { documentType: 'CC', documentNumber: cedula, fullName: 'Titular Prueba' }, opts.headers),
    201,
    'kyc',
  );
  expectStatus(await api.call('POST', `/verifications/${v.id}/review`, { approved: true }, opts.adminHeaders), 201, 'aprobar kyc');
  const m = expectStatus(
    await api.call('POST', `/users/${userId}/payout-methods`, {
      type: 'NEQUI', holderName: 'Titular Prueba', destination: opts.phone ?? '3001234567', holderDocumentType: 'CC', holderDocument: cedula,
    }, opts.headers),
    201,
    'medio de pago',
  );
  return { methodId: m.id as string, cedula, verificationId: v.id as string };
}
