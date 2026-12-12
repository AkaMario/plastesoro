var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable } from '@nestjs/common';
import pg from 'pg';
import { AppConfig } from './config.js';
// bigint (int8) y numeric llegan como string por defecto: los montos en COP caben en Number.
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1700, (v) => Number(v));
let DbService = class DbService {
    constructor(config) {
        if (!config.databaseUrl)
            throw new Error('Falta DATABASE_URL');
        this.pool = new pg.Pool({
            connectionString: config.databaseUrl,
            ssl: config.databaseSsl ? { rejectUnauthorized: false } : false,
            max: Number(process.env.DATABASE_POOL_MAX ?? 10),
            // PostGIS vive en public (local/CI) o en extensions (Supabase).
            options: '-c search_path=public,extensions',
        });
    }
    async query(sql, params = []) {
        const r = await this.pool.query(sql, params);
        return r.rows;
    }
    async one(sql, params = []) {
        return (await this.query(sql, params))[0];
    }
    /** Ejecuta fn dentro de una transacción; hace rollback si lanza. */
    async tx(fn) {
        const c = await this.pool.connect();
        try {
            await c.query('begin');
            const out = await fn(c);
            await c.query('commit');
            return out;
        }
        catch (err) {
            await c.query('rollback').catch(() => { });
            throw err;
        }
        finally {
            c.release();
        }
    }
    async onModuleDestroy() {
        await this.pool.end();
    }
};
DbService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [AppConfig])
], DbService);
export { DbService };
//# sourceMappingURL=db.service.js.map