import { AsyncLocalStorage } from 'node:async_hooks';
import type { Role } from '@plastesoro/contracts';

/** Quién hace la petición. Lo fija el AuthGuard; lo leen AccessService y la auditoría. */
export type Principal =
  | { kind: 'open' } // AUTH_ENABLED=false: todo abierto, como hasta ahora
  | { kind: 'anonymous' } // ruta pública sin token
  | {
      kind: 'user';
      authUserId: string;
      userId: string | null; // null si aún no vinculó perfil (POST /auth/link)
      role: Role | null;
      organizationId: string | null;
      email: string | null;
      claims: Record<string, unknown>;
    }
  | { kind: 'node'; nodeId: string };

export interface RequestContext {
  principal?: Principal;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

/** Principal actual; fuera de una petición HTTP (Worker, cola) es el sistema. */
export function currentPrincipal(): Principal | undefined {
  return requestContext.getStore()?.principal;
}
