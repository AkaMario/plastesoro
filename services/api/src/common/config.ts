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
  // Supabase Auth: JWT verificado con JWKS (ES256/RS256) o, en proyectos antiguos, con el secreto HS256.
  readonly supabaseUrl = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');
  readonly supabaseJwksUrl = process.env.SUPABASE_JWKS_URL || (this.supabaseUrl ? `${this.supabaseUrl}/auth/v1/.well-known/jwks.json` : '');
  readonly supabaseJwtIssuer = process.env.SUPABASE_JWT_ISSUER || (this.supabaseUrl ? `${this.supabaseUrl}/auth/v1` : '');
  readonly supabaseJwtAudience = process.env.SUPABASE_JWT_AUDIENCE || 'authenticated';
  readonly supabaseJwtSecret = process.env.SUPABASE_JWT_SECRET || undefined;
  /** Solo para firmar URLs temporales del bucket privado de KYC. Nunca se envía al frontend. */
  readonly supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || undefined;
  readonly kycBucket = process.env.KYC_BUCKET || 'kyc';
  /** Sal del servidor para el hash del número de documento (Ley 1581: nunca se guarda completo). */
  readonly kycHashSalt = process.env.KYC_HASH_SALT || 'dev-kyc-salt-cambiar';
  /** Ventana (s) para el reloj de la caneca en las peticiones firmadas con HMAC. */
  readonly nodeAuthMaxSkewSeconds = Number(process.env.NODE_AUTH_MAX_SKEW_SECONDS ?? 300);

  // Retiros (payouts). Hoy solo pagos simulados: SANDBOX interno o el sandbox de Wompi.
  readonly payoutProvider = (process.env.PAYOUT_PROVIDER || 'SANDBOX').toUpperCase();
  readonly payoutMinCop = Number(process.env.PAYOUT_MIN_COP ?? 10000);
  /** Llave para cifrar destino y documento del titular (AES-256-GCM). */
  readonly payoutDataKey = process.env.PAYOUT_DATA_KEY || 'dev-payout-data-key-cambiar';
  /** Interruptor de dinero real. Hoy no se usa: con false se bloquea cualquier llave o URL de producción. */
  readonly payoutsLiveEnabled = bool(process.env.PAYOUTS_LIVE_ENABLED, false);
  readonly sandboxWebhookSecret = process.env.PAYOUT_SANDBOX_WEBHOOK_SECRET || 'dev-sandbox-webhook-secret';
  readonly sandboxAutoComplete = bool(process.env.PAYOUT_SANDBOX_AUTO_COMPLETE, false);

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

  /** Secretos que siguen con el valor de desarrollo. */
  defaultSecrets(): string[] {
    const d: [string, boolean][] = [
      ['TOKEN_SECRET', this.tokenSecret === 'dev-token-secret-cambiar'],
      ['NODE_HMAC_MASTER_KEY', this.nodeHmacMasterKey === 'dev-node-master-key-cambiar'],
      ['KYC_HASH_SALT', this.kycHashSalt === 'dev-kyc-salt-cambiar'],
      ['PAYOUT_DATA_KEY', this.payoutDataKey === 'dev-payout-data-key-cambiar'],
    ];
    return d.filter(([, isDefault]) => isDefault).map(([k]) => k);
  }

  /** En producción con auth activa no se arranca con secretos de desarrollo. */
  checkSecrets(log: (msg: string) => void) {
    const bad = this.defaultSecrets();
    if (!this.production || !bad.length) return;
    const msg = `Secretos con valor de desarrollo: ${bad.join(', ')}`;
    if (this.authEnabled) throw new Error(`${msg}. Configúralos antes de activar AUTH_ENABLED en producción.`);
    log(`${msg} (se permite solo mientras AUTH_ENABLED=false)`);
  }
}
