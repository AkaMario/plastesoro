import { Global, Module } from '@nestjs/common';
import { AppConfig } from './config.js';
import { DbService } from './db.service.js';
import { QueueService } from './queue.service.js';
import { TokensService } from './tokens.service.js';

@Global()
@Module({
  providers: [AppConfig, DbService, TokensService, QueueService],
  exports: [AppConfig, DbService, TokensService, QueueService],
})
export class SharedModule {}
