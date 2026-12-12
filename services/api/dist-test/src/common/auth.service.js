var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { nodeRequestSigningPayload as contractPayload } from '@plastesoro/contracts';
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify } from 'jose';
import { createHash, createHmac } from 'node:crypto';
import { AppConfig } from './config.js';
import { DbService } from './db.service.js';
import { safeEqualHex, TokensService } from './tokens.service.js';
const ASYMMETRIC_ALGS = ['ES256', 'RS256', 'EdDSA'];
/** Cadena que firma la caneca en cada petición HTTP (además de la firma de cada depósito). */
export function nodeRequestSigningPayload(method, path, timestamp, rawBody) {
    return contractPayload(method, path, timestamp, createHash('sha256').update(rawBody ?? '').digest('hex'));
}
/**
 * Autenticación:
 *  - Personas: JWT de Supabase Auth. Con llaves asimétricas se verifica contra el JWKS público
 *    del proyecto (jose cachea las llaves); con el secreto HS256 heredado, si se configuró.
 *    El rol NO sale del JWT: sale de la tabla users (columna role), vinculada por auth_user_id.
 *  - Canecas: HMAC por petición con la llave propia de cada nodo (no usan JWT).
 */
let AuthService = class AuthService {
    constructor(config, db, tokens) {
        this.config = config;
        this.db = db;
        this.tokens = tokens;
        this.log = new Logger('Auth');
    }
    async verifyJwt(token) {
        let alg;
        try {
            alg = decodeProtectedHeader(token).alg;
        }
        catch {
            throw new UnauthorizedException('Token mal formado');
        }
        const opts = {
            issuer: this.config.supabaseJwtIssuer || undefined,
            audience: this.config.supabaseJwtAudience,
        };
        try {
            let payload;
            if (alg === 'HS256') {
                if (!this.config.supabaseJwtSecret)
                    throw new UnauthorizedException('Tokens HS256 no habilitados (falta SUPABASE_JWT_SECRET)');
                ({ payload } = await jwtVerify(token, new TextEncoder().encode(this.config.supabaseJwtSecret), { ...opts, algorithms: ['HS256'] }));
            }
            else {
                ({ payload } = await jwtVerify(token, this.keySet(), { ...opts, algorithms: ASYMMETRIC_ALGS }));
            }
            if (!payload.sub)
                throw new UnauthorizedException('Token sin sub');
            return payload;
        }
        catch (err) {
            if (err instanceof UnauthorizedException)
                throw err;
            this.log.debug(`JWT rechazado: ${err?.code ?? err?.message}`);
            throw new UnauthorizedException(err?.code === 'ERR_JWT_EXPIRED' ? 'Token vencido' : 'Token inválido');
        }
    }
    keySet() {
        if (!this.config.supabaseJwksUrl)
            throw new UnauthorizedException('Falta SUPABASE_URL para validar tokens');
        this.jwks ??= createRemoteJWKSet(new URL(this.config.supabaseJwksUrl), { cacheMaxAge: 10 * 60_000, cooldownDuration: 30_000 });
        return this.jwks;
    }
    /** Busca el perfil vinculado al usuario de Supabase (claim sub). */
    async principalFor(claims) {
        const u = await this.db.one(`select id, role, organization_id, email from users where auth_user_id = $1`, [claims.sub]);
        return {
            kind: 'user',
            authUserId: claims.sub,
            userId: u?.id ?? null,
            role: u?.role ?? null,
            organizationId: u?.organization_id ?? null,
            email: claims.email ?? u?.email ?? null,
            claims,
        };
    }
    /**
     * Verifica la firma HMAC de una caneca: headers x-node-id, x-node-timestamp (ms) y
     * x-node-signature = hex(HMAC(llave del nodo, METHOD\nPATH\nTIMESTAMP\nsha256(body))).
     * Cada firma sirve una sola vez (used_tokens) y el reloj debe estar en ±NODE_AUTH_MAX_SKEW_SECONDS.
     */
    async verifyNodeRequest(req) {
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
        if (!safeEqualHex(expected, sig))
            throw new UnauthorizedException('Firma HMAC de la caneca inválida');
        const node = await this.db.one(`select id from nodes where id = $1`, [nodeId]);
        if (!node)
            throw new UnauthorizedException('Caneca desconocida');
        await this.tokens.consume(this.db.pool, 'node-request', `node-req:${sig.toLowerCase()}`, Number(ts) + this.config.nodeAuthMaxSkewSeconds * 1000);
        return { kind: 'node', nodeId };
    }
};
AuthService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [AppConfig,
        DbService,
        TokensService])
], AuthService);
export { AuthService };
//# sourceMappingURL=auth.service.js.map