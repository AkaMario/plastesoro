var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { ForbiddenException, Injectable, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService } from './auth.service.js';
import { AppConfig } from './config.js';
export const ROLES_KEY = 'plastesoro:roles';
export const PUBLIC_KEY = 'plastesoro:public';
export const ALLOW_UNLINKED_KEY = 'plastesoro:allow-unlinked';
export const NODE_ACCESS_KEY = 'plastesoro:node-access';
/**
 * Roles que pueden usar el endpoint. PLATFORM_ADMIN pasa siempre. 'SYSTEM_NODE' significa que
 * también la caneca puede llamarlo firmando con HMAC (no con JWT).
 * Sin @Roles: cualquier persona autenticada con perfil (las reglas de dueño van en AccessService).
 */
export const Roles = (...roles) => SetMetadata(ROLES_KEY, roles);
/** Ruta abierta aun con AUTH_ENABLED=true (health, verificación pública, webhooks firmados). */
export const Public = () => SetMetadata(PUBLIC_KEY, true);
/** La caneca (HMAC) también puede leer esta ruta, sin cambiar quién más puede. */
export const NodeAccess = () => SetMetadata(NODE_ACCESS_KEY, true);
/** Ruta para usuarios de Supabase que aún no tienen perfil en users (/auth/me, /auth/link). */
export const AllowUnlinked = () => SetMetadata(ALLOW_UNLINKED_KEY, true);
/**
 * Guard global de autenticación y RBAC.
 * AUTH_ENABLED=false: no bloquea nada (principal "open"), igual que antes.
 * AUTH_ENABLED=true: exige JWT de Supabase (o firma HMAC de caneca donde @Roles incluye
 * SYSTEM_NODE), carga el rol desde la base de datos y aplica @Roles. Falla cerrado.
 */
let RolesGuard = class RolesGuard {
    constructor(reflector, config, auth) {
        this.reflector = reflector;
        this.config = config;
        this.auth = auth;
    }
    async canActivate(ctx) {
        if (ctx.getType() !== 'http')
            return true;
        const req = ctx.switchToHttp().getRequest();
        const set = (p) => {
            req.principal = p;
        };
        if (!this.config.authEnabled) {
            set({ kind: 'open' });
            return true;
        }
        const targets = [ctx.getHandler(), ctx.getClass()];
        const roles = this.reflector.getAllAndOverride(ROLES_KEY, targets) ?? [];
        const isPublic = this.reflector.getAllAndOverride(PUBLIC_KEY, targets) ?? false;
        const allowUnlinked = this.reflector.getAllAndOverride(ALLOW_UNLINKED_KEY, targets) ?? false;
        const nodeAccess = this.reflector.getAllAndOverride(NODE_ACCESS_KEY, targets) ?? false;
        if (req.headers['x-node-id']) {
            if (!roles.includes('SYSTEM_NODE') && !nodeAccess)
                throw new ForbiddenException('Las canecas no pueden usar este endpoint');
            set(await this.auth.verifyNodeRequest(req));
            return true;
        }
        const header = String(req.headers.authorization ?? '');
        const token = /^Bearer\s+(.+)$/i.exec(header)?.[1];
        if (!token) {
            if (isPublic) {
                set({ kind: 'anonymous' });
                return true;
            }
            throw new UnauthorizedException('Falta el token (Authorization: Bearer <access_token de Supabase>)');
        }
        const principal = await this.auth.principalFor(await this.auth.verifyJwt(token));
        set(principal);
        if (isPublic)
            return true;
        if (principal.kind !== 'user' || !principal.userId || !principal.role) {
            if (allowUnlinked)
                return true;
            throw new ForbiddenException('Tu cuenta aún no tiene perfil en Plastesoro: llama POST /auth/link');
        }
        if (principal.role === 'PLATFORM_ADMIN')
            return true;
        const personRoles = roles.filter((r) => r !== 'SYSTEM_NODE');
        if (roles.length && !personRoles.includes(principal.role)) {
            throw new ForbiddenException(`Rol ${principal.role} sin permiso para este endpoint`);
        }
        return true;
    }
};
RolesGuard = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [Reflector,
        AppConfig,
        AuthService])
], RolesGuard);
export { RolesGuard };
//# sourceMappingURL=roles.js.map