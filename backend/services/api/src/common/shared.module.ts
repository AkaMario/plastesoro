import { Global, Module } from '@nestjs/common';
import { AccessService } from './access.service.js';
import { AuditService } from './audit.service.js';
import { AuthService } from './auth.service.js';
import { AppConfig } from './config.js';
import { NotificationsService } from './notifications.service.js';
import { DbService } from './db.service.js';
import { QueueService } from './queue.service.js';
import { TokensService } from './tokens.service.js';

@Global()
@Module({
  providers: [AppConfig, DbService, TokensService, QueueService, AuthService, AccessService, AuditService, NotificationsService],
  exports: [AppConfig, DbService, TokensService, QueueService, AuthService, AccessService, AuditService, NotificationsService],
})
export class SharedModule {}
