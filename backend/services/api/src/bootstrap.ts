import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { AppConfig } from './common/config.js';
import { setupOpenApi } from './openapi.js';

/** Crea la app HTTP (la usan main.ts y las pruebas). */
export async function createApp(opts: { logger?: false } = {}): Promise<INestApplication> {
  // rawBody: la firma HMAC de las canecas y la de los webhooks se calculan sobre los bytes exactos.
  const app = await NestFactory.create(AppModule, { logger: opts.logger, bodyParser: true, rawBody: true });
  const config = app.get(AppConfig);
  app.enableCors({ origin: config.corsOrigins.includes('*') ? true : config.corsOrigins });
  app.enableShutdownHooks();
  setupOpenApi(app); // UI en /docs, JSON en /docs/openapi.json
  return app;
}
