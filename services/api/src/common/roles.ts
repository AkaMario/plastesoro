import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@plastesoro/contracts';
import { AppConfig } from './config.js';

export const ROLES_KEY = 'plastesoro:roles';
/** Declara qué roles pueden usar el endpoint. Hoy es solo documentación: ver RolesGuard. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Guard de RBAC. Con AUTH_ENABLED=false (por ahora) no bloquea nada.
 * Con AUTH_ENABLED=true falla cerrado en los endpoints con @Roles() hasta que se conecte
 * la autenticación real (Supabase Auth / JWT), para no exponer nada por error.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfig,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (!this.config.authEnabled) return true;
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!roles || roles.length === 0) return true;
    throw new ForbiddenException('Autenticación aún no implementada (AUTH_ENABLED=true)');
  }
}
