var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ConflictException, Injectable, UnprocessableEntityException, } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { from, of, switchMap, catchError, throwError } from 'rxjs';
import { DbService } from './db.service.js';
/**
 * Idempotencia para POST: si llega el encabezado Idempotency-Key, la primera respuesta se
 * guarda en idempotency_keys y los reintentos con la misma llave reciben esa misma respuesta.
 */
let IdempotencyInterceptor = class IdempotencyInterceptor {
    constructor(db) {
        this.db = db;
    }
    intercept(ctx, next) {
        if (ctx.getType() !== 'http')
            return next.handle();
        const req = ctx.switchToHttp().getRequest();
        const res = ctx.switchToHttp().getResponse();
        const header = req.headers['idempotency-key'];
        if (req.method !== 'POST' || !header)
            return next.handle();
        const key = `${req.method} ${req.path} ${String(header).slice(0, 200)}`;
        const requestHash = createHash('sha256').update(JSON.stringify(req.body ?? {})).digest('hex');
        return from(this.claim(key, requestHash)).pipe(switchMap((prev) => {
            if (prev) {
                res.status(prev.response_status);
                res.setHeader('Idempotent-Replay', 'true');
                return of(prev.response_body);
            }
            return next.handle().pipe(switchMap((body) => from(this.db.query(`update idempotency_keys set status = 'DONE', response_status = $2, response_body = $3 where key = $1`, [key, res.statusCode, JSON.stringify(body ?? null)])).pipe(switchMap(() => of(body)))), catchError((err) => from(this.db.query(`delete from idempotency_keys where key = $1 and status = 'IN_PROGRESS'`, [key])).pipe(switchMap(() => throwError(() => err)))));
        }));
    }
    async claim(key, requestHash) {
        const ins = await this.db.query(`insert into idempotency_keys (key, request_hash) values ($1, $2) on conflict (key) do nothing returning key`, [key, requestHash]);
        if (ins.length)
            return undefined;
        const prev = await this.db.one(`select * from idempotency_keys where key = $1`, [key]);
        if (!prev)
            return undefined;
        if (prev.request_hash !== requestHash) {
            throw new UnprocessableEntityException('Idempotency-Key reutilizada con otro cuerpo');
        }
        if (prev.status !== 'DONE')
            throw new ConflictException('Solicitud con esta Idempotency-Key en curso');
        return prev;
    }
};
IdempotencyInterceptor = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService])
], IdempotencyInterceptor);
export { IdempotencyInterceptor };
//# sourceMappingURL=idempotency.interceptor.js.map