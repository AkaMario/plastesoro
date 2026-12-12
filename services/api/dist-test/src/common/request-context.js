import { AsyncLocalStorage } from 'node:async_hooks';
export const requestContext = new AsyncLocalStorage();
/** Principal actual; fuera de una petición HTTP (Worker, cola) es el sistema. */
export function currentPrincipal() {
    return requestContext.getStore()?.principal;
}
//# sourceMappingURL=request-context.js.map