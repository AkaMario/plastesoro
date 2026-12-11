import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { nodeRequestSigningPayload as contractPayload } from '@plastesoro/contracts';
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTPayload } from 'jose';
import { createHash, createHmac } from 'node:crypto';
import { AppConfig } from './config.js';
import { DbService } from './db.service.js';
import { safeEqualHex, TokensService } from './tokens.service.js';
import type { Principal } from './request-context.js';

const ASYMMETRIC_ALGS = ['ES256', 'RS256', 'EdDSA'];

/** Cadena que firma la caneca en cada petición HTTP (además de la firma de cada depósito). */
export function nodeRequestSigningPayload(method: string, path: string, timestamp: string, rawBody: Buffer | string | undefined) {
  return contractPayload(method, path, timestamp, createHash('sha256').update(rawBody ?? '').digest('hex'));
}

/**
 * Autenticación:
 *  - Personas: JWT de Supabase Auth. Con llaves asimétricas se verifica contra el JWKS público
 *    del proyecto (jose cachea las llaves); con el secreto HS256 heredado, si se configuró.
 *    El rol NO sale del JWT: sale de la tabla users (columna role), vinculada por auth_user_id.
 *  - Canecas: HMAC por petición con la llave propia de cada nodo (no usan JWT).
 */
@Injectable()
export class AuthService {
  private readonly log = new Logger('Auth');
  private jwks?: ReturnType<typeof createRemoteJWKSet>;

  constructor(
    private readonly config: AppConfig,
    private readonly db: DbService,
    private readonly tokens: TokensService,
  ) {}

  async verifyJwt(token: string): Promise<JWTPayload & { sub: string }> {
    let alg: string | undefined;
    try {
      alg = decodeProtectedHeader(token).alg;
    } catch {
      throw new UnauthorizedException('Token mal formado');
    }
    const opts = {
      issuer: this.config.supabaseJwtIssuer || undefined,
      audience: this.config.supabaseJwtAudience,
    };
    try {
      let payload: JWTPayload;
      if (alg === 'HS256') {
        if (!this.config.supabaseJwtSecret) throw new UnauthorizedException('Tokens HS256 no habilitados (falta SUPABASE_JWT_SECRET)');
        ({ payload } = await jwtVerify(token, new TextEncoder().encode(this.config.supabaseJwtSecret), { ...opts, algorithms: ['HS256'] }));
      } else {
        ({ payload } = await jwtVerify(token, this.keySet(), { ...opts, algorithms: ASYMMETRIC_ALGS }));
      }
      if (!payload.sub) throw new UnauthorizedException('Token sin sub');
      return payload as JWTPayload & { sub: string };
    } catch (err: any) {
      if (err instanceof UnauthorizedException) throw err;
      this.log.debug(`JWT rechazado: ${err?.code ?? err?.message}`);
      throw new UnauthorizedException(err?.code === 'ERR_JWT_EXPIRED' ? 'Token vencido' : 'Token inválido');
    }
  }

  private keySet() {
    if (!this.config.supabaseJwksUrl) throw new UnauthorizedException('Falta SUPABASE_URL para validar tokens');
    this.jwks ??= createRemoteJWKSet(new URL(this.config.supabaseJwksUrl), { cacheMaxAge: 10 * 60_000, cooldownDuration: 30_000 });
    return this.jwks;
  }

  /** Busca el perfil vinculado al usuario de Supabase (claim sub). */
  async principalFor(claims: JWTPayload & { sub: string }): Promise<Principal> {
    const u = await this.db.one(`select id, role, organization_id, email from users where auth_user_id = $1`, [claims.sub]);
    return {
      kind: 'user',
      authUserId: claims.sub,
      userId: u?.id ?? null,
      role: u?.role ?? null,
      organizationId: u?.organization_id ?? null,
      email: (claims.email as string | undefined) ?? u?.email ?? null,
      claims,
    };
  }

  /**
   * Verifica la firma HMAC de una caneca: headers x-node-id, x-node-timestamp (ms) y
   * x-node-signature = hex(HMAC(llave del nodo, METHOD\nPATH\nTIMESTAMP\nsha256(body))).
   * Cada firma sirve una sola vez (used_tokens) y el reloj debe estar en ±NODE_AUTH_MAX_SKEW_SECONDS.
   */
  async verifyNodeRequest(req: { method: string; originalUrl: string; headers: Record<string, any>; rawBody?: Buffer }): Promise<Principal> {
    const nodeId = String(req.headers['x-node-id'] ?? '');
    const ts = String(req.headers['x-node-timestamp'] ?? '');
    const sig = String(req.headers['x-node-signature'] ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(nodeId) || !/^\d{10,16}$/.test(ts) || !/^[0-9a-f]{64}$/i.test(sig)) {
      throw new UnauthorizedException('Encabezados de firma de la caneca incompletos');
    }
    if (Math.abs(Date.now() - Number(ts)) > this.config.nodeAuthMaxSkewSeconds * 1000) {
      throw new UnauthorizedException('Reloj de la caneca fuera de la ventana permitida');
    }
    const expected = createHmac('sha256', this.tokens.nodeKey(nodeId))
      .update(nodeRequestSigningPayload(req.method, req.originalUrl, ts, req.rawBody))
      .digest('hex');
    if (!safeEqualHex(expected, sig)) throw new UnauthorizedException('Firma HMAC de la caneca inválida');
    const node = await this.db.one(`select id from nodes where id = $1`, [nodeId]);
    if (!node) throw new UnauthorizedException('Caneca desconocida');
    await this.tokens.consume(this.db.pool, 'node-request', `node-req:${sig.toLowerCase()}`, Number(ts) + this.config.nodeAuthMaxSkewSeconds * 1000);
    return { kind: 'node', nodeId };
  }
}
