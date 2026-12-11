import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

const keyFrom = (secret: string) => createHash('sha256').update(secret).digest();

/** AES-256-GCM: "v1.<iv>.<tag>.<cifrado>" en base64url. */
export function encryptField(secret: string, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', keyFrom(secret), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

export function decryptField(secret: string, box: string): string {
  const [v, iv, tag, ct] = box.split('.');
  if (v !== 'v1' || !iv || !tag || !ct) throw new Error('Campo cifrado con formato desconocido');
  const d = createDecipheriv('aes-256-gcm', keyFrom(secret), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64url')), d.final()]).toString('utf8');
}

/** Número de documento normalizado: mayúsculas, sin puntos, guiones ni espacios. */
export function normalizeDocument(n: string): string {
  return n.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** HMAC del documento con la sal del servidor. Ley 1581: es lo único que se guarda (más los últimos 4). */
export function documentHash(salt: string, type: string, number: string): string {
  return createHmac('sha256', salt).update(`${type}:${normalizeDocument(number)}`).digest('hex');
}

export const last4 = (s: string) => normalizeDocument(s).slice(-4);
