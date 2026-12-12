var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
import { Observable } from 'rxjs';
import { requestContext } from './request-context.js';
/**
 * Corre el handler dentro de un AsyncLocalStorage con el principal que fijó el guard, para que
 * servicios y auditoría sepan quién actúa sin pasarlo de mano en mano.
 */
let ContextInterceptor = class ContextInterceptor {
    intercept(ctx, next) {
        if (ctx.getType() !== 'http')
            return next.handle();
        const principal = ctx.switchToHttp().getRequest().principal;
        return new Observable((sub) => requestContext.run({ principal }, () => next.handle().subscribe(sub)));
    }
};
ContextInterceptor = __decorate([
    Injectable()
], ContextInterceptor);
export { ContextInterceptor };
//# sourceMappingURL=context.interceptor.js.map