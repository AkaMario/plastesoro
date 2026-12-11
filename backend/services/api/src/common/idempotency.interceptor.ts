import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  UnprocessableEntityException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { from, of, switchMap, catchError, throwError, type Observable } from 'rxjs';
import { DbService } from './db.service.js';

/**
 * Idempotencia para POST: si llega el encabezado Idempotency-Key, la primera respuesta se
 * guarda en idempotency_keys y los reintentos con la misma llave reciben esa misma respuesta.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly db: DbService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    const header = req.headers['idempotency-key'];
    if (req.method !== 'POST' || !header) return next.handle();

    const key = `${req.method} ${req.path} ${String(header).slice(0, 200)}`;
    const requestHash = createHash('sha256').update(JSON.stringify(req.body ?? {})).digest('hex');

    return from(this.claim(key, requestHash)).pipe(
      switchMap((prev) => {
        if (prev) {
          res.status(prev.response_status);
          res.setHeader('Idempotent-Replay', 'true');
          return of(prev.response_body);
        }
        return next.handle().pipe(
          switchMap((body) =>
            from(
              this.db.query(
                `update idempotency_keys set status = 'DONE', response_status = $2, response_body = $3 where key = $1`,
                [key, res.statusCode, JSON.stringify(body ?? null)],
              ),
            ).pipe(switchMap(() => of(body))),
          ),
          catchError((err) =>
            from(this.db.query(`delete from idempotency_keys where key = $1 and status = 'IN_PROGRESS'`, [key])).pipe(
              switchMap(() => throwError(() => err)),
            ),
          ),
        );
      }),
    );
  }

  private async claim(key: string, requestHash: string) {
    const ins = await this.db.query(
      `insert into idempotency_keys (key, request_hash) values ($1, $2) on conflict (key) do nothing returning key`,
      [key, requestHash],
    );
    if (ins.length) return undefined;
    const prev = await this.db.one(`select * from idempotency_keys where key = $1`, [key]);
    if (!prev) return undefined;
    if (prev.request_hash !== requestHash) {
      throw new UnprocessableEntityException('Idempotency-Key reutilizada con otro cuerpo');
    }
    if (prev.status !== 'DONE') throw new ConflictException('Solicitud con esta Idempotency-Key en curso');
    return prev as { response_status: number; response_body: unknown };
  }
}
