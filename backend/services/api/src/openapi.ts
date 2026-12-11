import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';

/**
 * Especificación OpenAPI. Nest descubre las rutas; aquí se completan resúmenes, cuerpos de
 * ejemplo y parámetros de consulta (los controladores validan con zod, no con DTOs).
 * UI en /docs y JSON en /docs/openapi.json.
 */

type Q = Record<string, { type: 'string' | 'number' | 'integer' | 'boolean'; description?: string; required?: boolean; example?: unknown }>;
interface Op {
  summary: string;
  description?: string;
  body?: Record<string, unknown>;
  query?: Q;
}

const ID = '00000000-0000-0000-0000-000000000000';
const NOW = '2026-12-11T15:00:00.000Z';

const OPS: Record<string, Op> = {
  'get /health': { summary: 'Estado de la API, base de datos, cola y MQTT' },

  // Identity
  'post /organizations': { summary: 'Crear organización B2B', body: { name: 'Bebidas del Caribe S.A.S.', nit: '900000001-1', pricePerKgCop: 2000, usesOwnFleet: false } },
  'get /organizations': { summary: 'Listar organizaciones' },
  'get /organizations/{id}': { summary: 'Detalle de organización' },
  'patch /organizations/{id}': { summary: 'Actualizar organización', body: { pricePerKgCop: 2200, usesOwnFleet: true } },
  'post /users': {
    summary: 'Crear usuario',
    description: 'role: CITIZEN, DRIVER, FLEET_OPERATOR, VALIDATOR_P2, B2B_ADMIN o SYSTEM_NODE. lat/lng opcionales (ubicación del driver).',
    body: { role: 'CITIZEN', fullName: 'Ana Recicladora', email: 'ana@ejemplo.co', phone: '+573001112233', verified: true, trustScore: 80 },
  },
  'get /users': { summary: 'Listar usuarios', query: { role: { type: 'string', example: 'DRIVER' }, organizationId: { type: 'string' } } },
  'get /users/{id}': { summary: 'Detalle de usuario (incluye trust_score)' },
  'patch /users/{id}': { summary: 'Actualizar usuario', body: { verified: true, trustScore: 75 } },
  'patch /users/{id}/location': { summary: 'Ubicación del driver (GPS)', body: { lat: 10.4236, lng: -75.5478 } },
  'patch /users/{id}/availability': { summary: 'Disponibilidad del driver', body: { available: true } },

  // Wallet / ledger
  'get /ledger/verify': { summary: 'Recalcula la cadena de hashes y la partida doble de todo el ledger' },
  'get /users/{id}/wallet': {
    summary: 'Billetera del usuario',
    description: 'enValidacionCop (retenido hasta Punto 2), adelantoCop, disponibleCop, retirableCop = disponible + adelanto, deudaCop.',
  },
  'get /users/{id}/ledger': { summary: 'Movimientos del usuario (más recientes primero)', query: { limit: { type: 'integer', example: 50 } } },
  'post /users/{id}/payouts': {
    summary: 'Retiro (PAYOUT): primero del adelanto, luego de disponible',
    body: { amountCop: 5000, idempotencyKey: 'retiro-2026-12-11-001' },
  },

  // Billing
  'post /billing/run-monthly': { summary: 'Corrida mensual de cargos (idempotente)', body: { period: '2026-11' } },
  'get /billing/organizations/{id}/summary': { summary: 'Resumen de facturación por periodo', query: { period: { type: 'string', example: '2026-12' } } },

  // Lots
  'get /lots': {
    summary: 'Listar lotes',
    query: { state: { type: 'string', example: 'BLOCK_LOCKED_AWAITING_PICKUP' }, nodeId: { type: 'string' }, pickupOrderId: { type: 'string' }, limit: { type: 'integer' } },
  },
  'get /lots/{id}': { summary: 'Detalle del lote con sus depósitos' },
  'get /lots/{id}/history': { summary: 'Historia del lote (eventos de la FSM)' },
  'post /lots/{id}/lock': { summary: 'Sellar lote con precinto (manual)', body: { sealCode: 'PS-0001A2B3C4' } },
  'post /lots/{id}/collect': {
    summary: 'Driver recoge el saco: precinto + geocerca de 100 m → IN_TRANSIT',
    body: { driverId: ID, sealCode: 'PS-0001A2B3C4', lat: 10.4331, lng: -75.5321 },
  },
  'post /lots/{id}/audit': {
    summary: 'Auditoría en Punto 2 (aprobado → liquidación; rechazado → reversa)',
    body: { validatorId: ID, approved: true, netWeightG: 8000, purity: 0.95, offendingDepositIds: [], reason: 'Opcional al rechazar' },
  },
  'post /lots/{id}/settle': { summary: 'Reintentar liquidación (idempotente)' },
  'post /lots/{id}/dispute': { summary: 'Abrir disputa', body: { reason: 'El usuario reclama el peso', actorUserId: ID } },

  // Nodes
  'post /nodes': {
    summary: 'Crear nodo (garita) con 3–4 bloques',
    body: {
      code: 'CTG-BOC-02', name: 'Garita Bocagrande 2', organizationId: ID, lat: 10.3985, lng: -75.5555,
      blocks: [{ level: 1, polymer: 'PET', capacityG: 20000 }, { level: 2, polymer: 'HDPE' }, { level: 3, polymer: 'PP' }, { level: 4, polymer: null }],
    },
  },
  'get /nodes': { summary: 'Listar nodos', query: { organizationId: { type: 'string' }, status: { type: 'string', example: 'ACTIVE' } } },
  'post /nodes/qr/claim': { summary: 'El usuario escanea el QR: abre sesión de 120 s en el nodo', body: { token: '<token del QR>', userId: ID } },
  'get /nodes/{id}': { summary: 'Detalle del nodo con bloques, zona y multiplicador' },
  'post /nodes/{id}/activate': { summary: 'Activar nodo (genera cargo SETUP)' },
  'post /nodes/{id}/status': { summary: 'Cambiar estado del nodo', body: { status: 'MAINTENANCE' } },
  'get /nodes/{id}/qr': { summary: 'QR dinámico firmado para la pantalla de la garita (TTL 30 s)' },
  'post /nodes/{id}/telemetry': {
    summary: 'Telemetría de bloques (al 80 % sella y despacha)',
    body: { batteryPct: 87, reportedAt: NOW, blocks: [{ level: 1, fillRatio: 0.42, locked: false }] },
  },
  'post /nodes/{id}/rear-door/verify': { summary: 'La garita valida el token de la puerta trasera (un solo uso)', body: { token: '<token>' } },

  // Deposits
  'post /deposits': {
    summary: 'Depósito de la garita (idempotente por idempotencyKey)',
    description:
      'Sin userId usa la sesión QR abierta. Sin blockId elige el primer bloque abierto en cascada. ' +
      'signature = HMAC-SHA256 hex de depositSigningPayload (obligatoria si REQUIRE_SIGNED_DEPOSITS=true). ' +
      'Responde 201 si es nuevo y 200 si es repetido (replay: true). Incluye la racha actualizada del usuario.',
    body: { idempotencyKey: 'sim-6c1f…', nodeId: ID, accepted: true, polymer: 'PET', weightGrams: 850, capturedAt: NOW },
  },
  'get /deposits': { summary: 'Listar depósitos', query: { userId: { type: 'string' }, nodeId: { type: 'string' }, lotId: { type: 'string' }, limit: { type: 'integer' } } },
  'get /deposits/{id}': { summary: 'Detalle de depósito' },

  // Streaks
  'get /streaks/milestones': { summary: 'Hitos de racha (días, nombre, insignia)' },
  'get /streaks/leaderboard': { summary: 'Ranking por racha vigente', query: { limit: { type: 'integer', example: 20 }, zoneId: { type: 'string' } } },
  'post /streaks/recompute/{userId}': { summary: 'Soporte: recalcular racha desde los depósitos (idempotente)' },
  'get /users/{id}/streak': {
    summary: 'Racha del usuario',
    description: 'displayedDays es la racha que se muestra hoy (0 si ya se rompió). atRisk: aún no recicla hoy. Congeladores: 1 cada 7 días, máx. 2.',
  },
  'get /users/{id}/streak/calendar': { summary: 'Calendario de actividad (depósitos y kg por día)', query: { days: { type: 'integer', example: 30 } } },

  // Logistics
  'post /logistics/dispatch': { summary: 'Despachar un lote sellado o todos los pendientes', body: { lotId: ID } },
  'get /pickup-orders': { summary: 'Listar órdenes de recolección', query: { status: { type: 'string', example: 'ASSIGNED' }, driverId: { type: 'string' } } },
  'get /pickup-orders/{id}': { summary: 'Detalle de la orden con lotes, precintos y coordenadas' },
  'post /pickup-orders/{id}/accept': { summary: 'Driver toma o confirma la orden', body: { driverId: ID } },
  'post /pickup-orders/{id}/rear-door-token': {
    summary: 'Token de puerta trasera (TTL 120 s): orden asignada + geocerca',
    body: { driverId: ID, nodeId: ID, lat: 10.4331, lng: -75.5321 },
  },
  'post /pickup-orders/{id}/deliver': { summary: 'Entrega en Punto 2', body: { driverId: ID } },
  'post /pickup-orders/{id}/cancel': { summary: 'Cancelar orden sin recoger' },
  'post /fleet-vehicles': { summary: 'Registrar vehículo de flota propia', body: { organizationId: ID, plate: 'ABC123', kind: 'MOTOCARRO', capacityKg: 300, driverUserId: ID } },
  'get /fleet-vehicles': { summary: 'Listar vehículos', query: { organizationId: { type: 'string' } } },
  'patch /fleet-vehicles/{id}': { summary: 'Actualizar vehículo', body: { active: true, driverUserId: ID } },

  // Compliance
  'post /compliance/certificates': { summary: 'Emitir certificado Ley REP del periodo', body: { organizationId: ID, period: '2026-12' } },
  'get /compliance/certificates': { summary: 'Listar certificados', query: { organizationId: { type: 'string' } } },
  'get /compliance/certificates/verify/{code}': { summary: 'Verificación pública del certificado (REP-AAAAMM-XXXXXXXX)' },

  // Geo
  'post /geo/zones': {
    summary: 'Crear zona (GeoJSON Polygon/MultiPolygon)',
    description: 'kind: ESTABLECIMIENTO (×1.0), PLAYA (×1.25), CANO (×1.55).',
    body: { name: 'Playa Marbella', kind: 'PLAYA', area: { type: 'Polygon', coordinates: [[[-75.54, 10.43], [-75.53, 10.43], [-75.53, 10.44], [-75.54, 10.44], [-75.54, 10.43]]] } },
  },
  'get /geo/zones': { summary: 'Zonas con polígono GeoJSON y multiplicador' },
  'get /geo/nodes/nearby': {
    summary: 'Nodos activos cercanos con disponibilidad y multiplicador',
    query: { lat: { type: 'number', required: true, example: 10.4236 }, lng: { type: 'number', required: true, example: -75.5478 }, radiusM: { type: 'number', example: 2000 }, limit: { type: 'integer' } },
  },
  'get /geo/heatmap': { summary: 'Mapa de calor de kg por celda', query: { cell: { type: 'number', example: 0.005 }, days: { type: 'integer', example: 30 } } },
  'get /geo/zones/performance': { summary: 'Desempeño por zona', query: { days: { type: 'integer', example: 30 } } },
  'get /geo/nodes/low-activity': { summary: 'Nodos de baja concurrencia (candidatos a reubicar)', query: { days: { type: 'integer' }, maxDeposits: { type: 'integer', example: 5 } } },
};

const TAGS: [RegExp, string][] = [
  [/^\/health/, 'Health'],
  [/^\/(organizations|users\/\{id\}\/(location|availability)$|users(\/\{id\})?$)/, 'Identity'],
  [/^\/users\/\{id\}\/streak|^\/streaks/, 'Rachas'],
  [/^\/users\/\{id\}\/(wallet|ledger|payouts)|^\/ledger/, 'Billetera y ledger'],
  [/^\/nodes/, 'Nodos'],
  [/^\/deposits/, 'Depósitos'],
  [/^\/lots/, 'Lotes'],
  [/^\/(logistics|pickup-orders|fleet-vehicles)/, 'Logística'],
  [/^\/billing/, 'Facturación'],
  [/^\/compliance/, 'Ley REP'],
  [/^\/geo/, 'Geo'],
];

export function buildOpenApi(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Plastesoro API')
    .setVersion('0.1.0')
    .setDescription(
      'Backend de Plastesoro. Hoy los endpoints están abiertos (sin autenticación; vendrá después). ' +
        'Montos en COP enteros; pesos en gramos; coordenadas lat/lng WGS84. ' +
        'Los POST aceptan el encabezado Idempotency-Key. Errores: { statusCode, message, ... }.',
    )
    .build();
  const doc = SwaggerModule.createDocument(app, config);
  doc.components ??= {};
  doc.components.schemas = {
    ...(doc.components.schemas ?? {}),
    Error: {
      type: 'object',
      properties: {
        statusCode: { type: 'integer', example: 409 },
        message: { type: 'string', example: 'Transición de lote no permitida: IN_TRANSIT -> SETTLED' },
        issues: { type: 'array', items: { type: 'object', properties: { path: { type: 'string' }, message: { type: 'string' } } } },
      },
    },
  };
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item as Record<string, any>)) {
      const meta = OPS[`${method} ${path}`];
      op.tags = [TAGS.find(([re]) => re.test(path))?.[1] ?? 'Otros'];
      if (meta) {
        op.summary = meta.summary;
        if (meta.description) op.description = meta.description;
        if (meta.body) {
          op.requestBody = { required: true, content: { 'application/json': { schema: { type: 'object' }, example: meta.body } } };
        }
        for (const [name, q] of Object.entries(meta.query ?? {})) {
          op.parameters = [...(op.parameters ?? []), { name, in: 'query', required: !!q.required, description: q.description, schema: { type: q.type }, example: q.example }];
        }
      }
      if (method === 'post') {
        op.parameters = [
          ...(op.parameters ?? []),
          { name: 'Idempotency-Key', in: 'header', required: false, description: 'Reintentos con la misma llave devuelven la misma respuesta', schema: { type: 'string' } },
        ];
      }
      op.responses = {
        ...(op.responses ?? {}),
        '400': { description: 'Datos inválidos', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        '404': { description: 'No encontrado', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        '409': { description: 'Conflicto de estado (FSM, nodo lleno o inactivo, duplicado)', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
      };
    }
  }
  return doc;
}

export function setupOpenApi(app: INestApplication) {
  SwaggerModule.setup('docs', app, () => buildOpenApi(app), {
    jsonDocumentUrl: 'docs/openapi.json',
    yamlDocumentUrl: 'docs/openapi.yaml',
    customSiteTitle: 'Plastesoro API',
  });
}

export const OPENAPI_OPERATIONS = OPS;
