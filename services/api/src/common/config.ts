import { Injectable } from '@nestjs/common';

function bool(v: string | undefined, def = false): boolean {
  if (v === undefined || v === '') return def;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

/** Configuración leída del entorno al arrancar. Ver .env.example. */
@Injectable()
export class AppConfig {
  readonly port = Number(process.env.PORT ?? 3000);
  readonly databaseUrl = process.env.DATABASE_URL ?? '';
  readonly databaseSsl = bool(process.env.DATABASE_SSL, !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? ''));
  readonly redisUrl = process.env.REDIS_URL || undefined;
  readonly mqttUrl = process.env.MQTT_URL || undefined;
  readonly mqttUsername = process.env.MQTT_USERNAME || undefined;
  readonly mqttPassword = process.env.MQTT_PASSWORD || undefined;
  readonly authEnabled = bool(process.env.AUTH_ENABLED, false);
  readonly tokenSecret = process.env.TOKEN_SECRET || 'dev-token-secret-cambiar';
  readonly nodeHmacMasterKey = process.env.NODE_HMAC_MASTER_KEY || 'dev-node-master-key-cambiar';
  readonly requireSignedDeposits = bool(process.env.REQUIRE_SIGNED_DEPOSITS, false);
  readonly corsOrigins = (process.env.CORS_ORIGINS ?? '*').split(',').map((s) => s.trim()).filter(Boolean);

  // Reglas de negocio con valores por defecto del documento de arquitectura.
  readonly qrTtlSeconds = Number(process.env.QR_TTL_SECONDS ?? 30);
  readonly sessionTtlSeconds = Number(process.env.SESSION_TTL_SECONDS ?? 120);
  readonly rearDoorTtlSeconds = Number(process.env.REAR_DOOR_TTL_SECONDS ?? 120);
  readonly geofenceMeters = Number(process.env.GEOFENCE_METERS ?? 100);
  readonly batchRadiusMeters = Number(process.env.BATCH_RADIUS_METERS ?? 3000);
  readonly batchMaxNodes = Number(process.env.BATCH_MAX_NODES ?? 4);
  readonly driverSearchRadiusMeters = Number(process.env.DRIVER_SEARCH_RADIUS_METERS ?? 10000);
  readonly telemetryFlushMs = Number(process.env.TELEMETRY_FLUSH_MS ?? 2000);

  get production(): boolean {
    return process.env.NODE_ENV === 'production';
  }
}
