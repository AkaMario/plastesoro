import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { requestContext } from './request-context.js';

/**
 * Corre el handler dentro de un AsyncLocalStorage con el principal que fijó el guard, para que
 * servicios y auditoría sepan quién actúa sin pasarlo de mano en mano.
 */
@Injectable()
export class ContextInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (ctx.getType() !== 'http') return next.handle();
    const principal = ctx.switchToHttp().getRequest().principal;
    return new Observable((sub) => requestContext.run({ principal }, () => next.handle().subscribe(sub)));
  }
}
