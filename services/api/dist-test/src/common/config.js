var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Injectable } from '@nestjs/common';
function bool(v, def = false) {
    if (v === undefined || v === '')
        return def;
    return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}
/** Configuración leída del entorno al arrancar. Ver .env.example. */
let AppConfig = class AppConfig {
    constructor() {
        this.port = Number(process.env.PORT ?? 3000);
        this.databaseUrl = process.env.DATABASE_URL ?? '';
        this.databaseSsl = bool(process.env.DATABASE_SSL, !/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? ''));
        this.redisUrl = process.env.REDIS_URL || undefined;
        this.mqttUrl = process.env.MQTT_URL || undefined;
        this.mqttUsername = process.env.MQTT_USERNAME || undefined;
        this.mqttPassword = process.env.MQTT_PASSWORD || undefined;
        this.authEnabled = bool(process.env.AUTH_ENABLED, false);
        this.tokenSecret = process.env.TOKEN_SECRET || 'dev-token-secret-cambiar';
        this.nodeHmacMasterKey = process.env.NODE_HMAC_MASTER_KEY || 'dev-node-master-key-cambiar';
        this.requireSignedDeposits = bool(process.env.REQUIRE_SIGNED_DEPOSITS, false);
        // Supabase Auth: JWT verificado con JWKS (ES256/RS256) o, en proyectos antiguos, con el secreto HS256.
        this.supabaseUrl = (process.env.SUPABASE_URL ?? '').replace(/\/+$/, '');
        this.supabaseJwksUrl = process.env.SUPABASE_JWKS_URL || (this.supabaseUrl ? `${this.supabaseUrl}/auth/v1/.well-known/jwks.json` : '');
        this.supabaseJwtIssuer = process.env.SUPABASE_JWT_ISSUER || (this.supabaseUrl ? `${this.supabaseUrl}/auth/v1` : '');
        this.supabaseJwtAudience = process.env.SUPABASE_JWT_AUDIENCE || 'authenticated';
        this.supabaseJwtSecret = process.env.SUPABASE_JWT_SECRET || undefined;
        /** Solo para firmar URLs temporales del bucket privado de KYC. Nunca se envía al frontend. */
        this.supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || undefined;
        this.kycBucket = process.env.KYC_BUCKET || 'kyc';
        /** Sal del servidor para el hash del número de documento (Ley 1581: nunca se guarda completo). */
        this.kycHashSalt = process.env.KYC_HASH_SALT || 'dev-kyc-salt-cambiar';
        /** Ventana (s) para el reloj de la caneca en las peticiones firmadas con HMAC. */
        this.nodeAuthMaxSkewSeconds = Number(process.env.NODE_AUTH_MAX_SKEW_SECONDS ?? 300);
        // Retiros (payouts). Hoy solo pagos simulados: SANDBOX interno o el sandbox de Wompi.
        this.payoutProvider = (process.env.PAYOUT_PROVIDER || 'SANDBOX').toUpperCase();
        this.payoutMinCop = Number(process.env.PAYOUT_MIN_COP ?? 10000);
        /** Llave para cifrar destino y documento del titular (AES-256-GCM). */
        this.payoutDataKey = process.env.PAYOUT_DATA_KEY || 'dev-payout-data-key-cambiar';
        /** Interruptor de dinero real. Hoy no se usa: con false se bloquea cualquier llave o URL de producción. */
        this.payoutsLiveEnabled = bool(process.env.PAYOUTS_LIVE_ENABLED, false);
        this.sandboxWebhookSecret = process.env.PAYOUT_SANDBOX_WEBHOOK_SECRET || 'dev-sandbox-webhook-secret';
        this.sandboxAutoComplete = bool(process.env.PAYOUT_SANDBOX_AUTO_COMPLETE, false);
        this.corsOrigins = (process.env.CORS_ORIGINS ?? '*').split(',').map((s) => s.trim()).filter(Boolean);
        // Reglas de negocio con valores por defecto del documento de arquitectura.
        this.qrTtlSeconds = Number(process.env.QR_TTL_SECONDS ?? 30);
        this.sessionTtlSeconds = Number(process.env.SESSION_TTL_SECONDS ?? 120);
        this.rearDoorTtlSeconds = Number(process.env.REAR_DOOR_TTL_SECONDS ?? 120);
        this.geofenceMeters = Number(process.env.GEOFENCE_METERS ?? 100);
        this.batchRadiusMeters = Number(process.env.BATCH_RADIUS_METERS ?? 3000);
        this.batchMaxNodes = Number(process.env.BATCH_MAX_NODES ?? 4);
        this.driverSearchRadiusMeters = Number(process.env.DRIVER_SEARCH_RADIUS_METERS ?? 10000);
        this.telemetryFlushMs = Number(process.env.TELEMETRY_FLUSH_MS ?? 2000);
    }
    get production() {
        return process.env.NODE_ENV === 'production';
    }
    /** Secretos que siguen con el valor de desarrollo. */
    defaultSecrets() {
        const d = [
            ['TOKEN_SECRET', this.tokenSecret === 'dev-token-secret-cambiar'],
            ['NODE_HMAC_MASTER_KEY', this.nodeHmacMasterKey === 'dev-node-master-key-cambiar'],
            ['KYC_HASH_SALT', this.kycHashSalt === 'dev-kyc-salt-cambiar'],
            ['PAYOUT_DATA_KEY', this.payoutDataKey === 'dev-payout-data-key-cambiar'],
        ];
        return d.filter(([, isDefault]) => isDefault).map(([k]) => k);
    }
    /** En producción con auth activa no se arranca con secretos de desarrollo. */
    checkSecrets(log) {
        const bad = this.defaultSecrets();
        if (!this.production || !bad.length)
            return;
        const msg = `Secretos con valor de desarrollo: ${bad.join(', ')}`;
        if (this.authEnabled)
            throw new Error(`${msg}. Configúralos antes de activar AUTH_ENABLED en producción.`);
        log(`${msg} (se permite solo mientras AUTH_ENABLED=false)`);
    }
};
AppConfig = __decorate([
    Injectable()
], AppConfig);
export { AppConfig };
//# sourceMappingURL=config.js.map