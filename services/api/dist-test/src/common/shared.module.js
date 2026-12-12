var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Global, Module } from '@nestjs/common';
import { AccessService } from './access.service.js';
import { AuditService } from './audit.service.js';
import { AuthService } from './auth.service.js';
import { AppConfig } from './config.js';
import { NotificationsService } from './notifications.service.js';
import { DbService } from './db.service.js';
import { QueueService } from './queue.service.js';
import { TokensService } from './tokens.service.js';
let SharedModule = class SharedModule {
};
SharedModule = __decorate([
    Global(),
    Module({
        providers: [AppConfig, DbService, TokensService, QueueService, AuthService, AccessService, AuditService, NotificationsService],
        exports: [AppConfig, DbService, TokensService, QueueService, AuthService, AccessService, AuditService, NotificationsService],
    })
], SharedModule);
export { SharedModule };
//# sourceMappingURL=shared.module.js.map