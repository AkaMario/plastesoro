var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { AppConfig } from './config.js';
const b64 = (s) => Buffer.from(s).toString('base64url');
export function safeEqualHex(a, b) {
    const ba = Buffer.from(a, 'hex');
    const bb = Buffer.from(b, 'hex');
    return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}
/** Tokens firmados con HMAC-SHA256 y expiración corta (QR dinámico, puerta trasera). */
let TokensService = class TokensService {
    constructor(config) {
        this.config = config;
    }
    sign(kind, payload, ttlSeconds) {
        const jti = randomUUID();
        const exp = Date.now() + ttlSeconds * 1000;
        const body = b64(JSON.stringify({ k: kind, jti, exp, p: payload }));
        const sig = createHmac('sha256', this.config.tokenSecret).update(body).digest('base64url');
        return { token: `${body}.${sig}`, jti, expiresAt: new Date(exp), payload };
    }
    verify(kind, token) {
        const [body, sig] = String(token ?? '').split('.');
        if (!body || !sig)
            throw new UnauthorizedException('Token mal formado');
        const expected = createHmac('sha256', this.config.tokenSecret).update(body).digest();
        const got = Buffer.from(sig, 'base64url');
        if (got.length !== expected.length || !timingSafeEqual(got, expected)) {
            throw new UnauthorizedException('Firma de token inválida');
        }
        const data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
        if (data.k !== kind)
            throw new UnauthorizedException('Tipo de token incorrecto');
        if (typeof data.exp !== 'number' || data.exp < Date.now())
            throw new UnauthorizedException('Token vencido');
        return { jti: data.jti, exp: data.exp, payload: data.p };
    }
    /** Marca el token como usado; lanza si ya se usó (un solo uso). */
    async consume(db, kind, jti, exp) {
        const r = await db.query(`insert into used_tokens (jti, kind, expires_at) values ($1, $2, to_timestamp($3 / 1000.0))
       on conflict (jti) do nothing returning jti`, [jti, kind, exp]);
        if (r.rowCount === 0)
            throw new UnauthorizedException('Token ya utilizado');
    }
    /** Llave HMAC propia de cada caneca, derivada de la llave maestra. */
    nodeKey(nodeId) {
        return createHmac('sha256', this.config.nodeHmacMasterKey).update(`node:${nodeId}`).digest();
    }
};
TokensService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [AppConfig])
], TokensService);
export { TokensService };
//# sourceMappingURL=tokens.service.js.map