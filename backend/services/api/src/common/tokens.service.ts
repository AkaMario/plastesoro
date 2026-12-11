import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { AppConfig } from './config.js';
import type { Queryable } from './db.service.js';

export interface SignedToken<T> {
  token: string;
  jti: string;
  expiresAt: Date;
  payload: T;
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');

export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

/** Tokens firmados con HMAC-SHA256 y expiración corta (QR dinámico, puerta trasera). */
@Injectable()
export class TokensService {
  constructor(private readonly config: AppConfig) {}

  sign<T extends object>(kind: string, payload: T, ttlSeconds: number): SignedToken<T> {
    const jti = randomUUID();
    const exp = Date.now() + ttlSeconds * 1000;
    const body = b64(JSON.stringify({ k: kind, jti, exp, p: payload }));
    const sig = createHmac('sha256', this.config.tokenSecret).update(body).digest('base64url');
    return { token: `${body}.${sig}`, jti, expiresAt: new Date(exp), payload };
  }

  verify<T>(kind: string, token: string): { jti: string; exp: number; payload: T } {
    const [body, sig] = String(token ?? '').split('.');
    if (!body || !sig) throw new UnauthorizedException('Token mal formado');
    const expected = createHmac('sha256', this.config.tokenSecret).update(body).digest();
    const got = Buffer.from(sig, 'base64url');
    if (got.length !== expected.length || !timingSafeEqual(got, expected)) {
      throw new UnauthorizedException('Firma de token inválida');
    }
    const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (data.k !== kind) throw new UnauthorizedException('Tipo de token incorrecto');
    if (typeof data.exp !== 'number' || data.exp < Date.now()) throw new UnauthorizedException('Token vencido');
    return { jti: data.jti, exp: data.exp, payload: data.p as T };
  }

  /** Marca el token como usado; lanza si ya se usó (un solo uso). */
  async consume(db: Queryable, kind: string, jti: string, exp: number): Promise<void> {
    const r = await db.query(
      `insert into used_tokens (jti, kind, expires_at) values ($1, $2, to_timestamp($3 / 1000.0))
       on conflict (jti) do nothing returning jti`,
      [jti, kind, exp],
    );
    if (r.rowCount === 0) throw new UnauthorizedException('Token ya utilizado');
  }

  /** Llave HMAC propia de cada caneca, derivada de la llave maestra. */
  nodeKey(nodeId: string): Buffer {
    return createHmac('sha256', this.config.nodeHmacMasterKey).update(`node:${nodeId}`).digest();
  }
}
