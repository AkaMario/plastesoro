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
  'get /health': { summary: 'Estado de la API, base de datos, cola, MQTT, auth y proveedor de retiros' },

  // Auth (Supabase)
  'get /auth/me': {
    summary: 'Quién soy: usuario de Supabase y su perfil en Plastesoro',
    description: 'Con AUTH_ENABLED=true requiere Authorization: Bearer <access_token de Supabase>. linked=false si aún no hay perfil.',
  },
  'post /auth/link': {
    summary: 'Crea (o devuelve) el perfil CITIZEN del usuario de Supabase',
    description: 'Idempotente. El rol nunca sale del token: los roles de staff los asigna un PLATFORM_ADMIN.',
    body: { fullName: 'Ana Recicladora', phone: '+573001112233' },
  },

  // Identity
  'post /organizations': { summary: 'Crear organización B2B', body: { name: 'Bebidas del Caribe S.A.S.', nit: '900000001-1', pricePerKgCop: 2000, usesOwnFleet: false } },
  'get /organizations': { summary: 'Listar organizaciones' },
  'get /organizations/{id}': { summary: 'Detalle de organización' },
  'patch /organizations/{id}': { summary: 'Actualizar organización', body: { pricePerKgCop: 2200, usesOwnFleet: true } },
  'post /users': {
    summary: 'Crear usuario',
    description: 'role: CITIZEN, DRIVER, FLEET_OPERATOR, VALIDATOR_P2, B2B_ADMIN, SYSTEM_NODE o PLATFORM_ADMIN. lat/lng opcionales (driver). authUserId vincula un usuario de Supabase. Con auth: PLATFORM_ADMIN, o B2B_ADMIN para DRIVER/FLEET_OPERATOR de su organización.',
    body: { role: 'CITIZEN', fullName: 'Ana Recicladora', email: 'ana@ejemplo.co', phone: '+573001112233', verified: true, trustScore: 80 },
  },
  'get /users': { summary: 'Listar usuarios', query: { role: { type: 'string', example: 'DRIVER' }, organizationId: { type: 'string' } } },
  'get /users/{id}': { summary: 'Detalle de usuario (incluye trust_score)' },
  'patch /users/{id}': {
    summary: 'Actualizar usuario',
    description: 'El propio usuario cambia nombre, correo y teléfono. role, organizationId, trustScore, verified y authUserId: solo PLATFORM_ADMIN (queda en admin_actions; trustScore queda en trust_events).',
    body: { fullName: 'Ana M. Recicladora', phone: '+573001112233' },
  },
  'get /users/{id}/trust-events': { summary: 'Historial del trust score (cada cambio con motivo, lote y actor)', query: { limit: { type: 'integer', example: 50 } } },
  'post /users/{id}/trust/recompute': { summary: 'Reconstruye el trust score desde trust_events y lo corrige si difiere' },
  'patch /users/{id}/location': { summary: 'Ubicación del driver (GPS)', body: { lat: 10.4236, lng: -75.5478 } },
  'patch /users/{id}/availability': { summary: 'Disponibilidad del driver', body: { available: true } },

  // Wallet / ledger
  // Recibos impresos, canje y bonos
  'get /nodes/{id}/receipt': { summary: 'Recibo abierto de la garita: lo que lleva la persona que deposita (kg, valor en efectivo y en bono)' },
  'post /nodes/{id}/receipt/close': {
    summary: 'La persona elige efectivo o bono en la pantalla: se emite el recibo y vuelve lo que se imprime',
    description: 'Solo la caneca (HMAC). Devuelve código, kg, valor, vencimiento (20 días) y los 3 puntos de canje más cercanos.',
    body: { choice: 'CASH' },
  },
  'get /receipts': { summary: 'Listar recibos (por garita o estado)', query: { nodeId: { type: 'string' }, status: { type: 'string', example: 'ISSUED' }, limit: { type: 'integer' } } },
  'get /receipts/{code}': { summary: 'Consulta pública de un recibo por código (R-XXXX-XXXX): estado, valor y vencimiento' },
  'post /receipts/redeem': {
    summary: 'Cobrar recibos en el punto de canje (todo o nada)',
    description: 'REDEMPTION_CASHIER. Los de efectivo se pagan en caja; los de bono se juntan en un bono que vale 20 % más.',
    body: { codes: ['R-7KQ4-M2XP', 'R-9HDT-3CWE'] },
  },
  'get /redemptions': { summary: 'Canjes del cajero (por defecto, los de hoy)', query: { today: { type: 'boolean' }, limit: { type: 'integer' } } },
  'post /receipts/expire': { summary: 'Vencer recibos y bonos con más de 20 días (el valor vuelve a la plataforma)', body: {} },
  'get /vouchers/{code}': { summary: 'Consulta pública de un bono por código (B-XXXX-XXXX)' },
  'post /vouchers/{code}/redeem': { summary: 'El comercio aliado recibe un bono', description: 'MERCHANT: usa el comercio de su usuario.', body: {} },
  'get /vouchers': { summary: 'Bonos recibidos por el comercio', query: { limit: { type: 'integer' } } },
  'get /redemption-points': { summary: 'Puntos de canje activos con ubicación y horario (público, para el mapa)' },
  'get /merchants': { summary: 'Comercios aliados que reciben bonos (público, para el mapa)' },

  'get /ledger/verify': { summary: 'Recalcula la cadena de hashes y la partida doble de todo el ledger' },
  'get /users/{id}/wallet': {
    summary: 'Billetera del usuario',
    description: 'enValidacionCop (retenido hasta Punto 2), adelantoCop, disponibleCop, retirableCop = disponible + adelanto, deudaCop.',
  },
  'get /users/{id}/ledger': { summary: 'Movimientos del usuario (más recientes primero)', query: { limit: { type: 'integer', example: 50 } } },
  'get /users/{id}/payout-methods': { summary: 'Medios de retiro del usuario (destino enmascarado ••••1234)' },
  'post /users/{id}/payout-methods': {
    summary: 'Registrar medio de retiro (exige KYC aprobado)',
    description:
      'type: NEQUI | DAVIPLATA (celular), CUENTA_BANCARIA (bankCode + accountType), BRE_B (llave). holderDocument debe ser el mismo documento verificado. ' +
      'Destino y documento se guardan cifrados y nunca se devuelven.',
    body: { type: 'NEQUI', holderName: 'Ana Recicladora', destination: '3001234567', holderDocumentType: 'CC', holderDocument: '1047000000' },
  },
  'delete /payout-methods/{id}': { summary: 'Desactivar medio de retiro' },
  'post /users/{id}/payouts': {
    summary: 'Solicitar retiro: primero del adelanto, luego de disponible',
    description:
      'Exige KYC aprobado y el mínimo PAYOUT_MIN_COP. Asiento PAYOUT: usuario → PAGOS_EN_TRANSITO. Queda PROCESSING hasta el webhook de la pasarela: ' +
      'PAID (tránsito → PAGOS_SALIENTES) o FAILED (vuelve al usuario). Idempotente por idempotencyKey: 201 nuevo, 200 repetido.',
    body: { amountCop: 20000, methodId: ID, idempotencyKey: 'retiro-2026-12-11-001' },
  },
  'get /users/{id}/payouts': { summary: 'Retiros del usuario' },
  'get /payouts': { summary: 'Todos los retiros (PLATFORM_ADMIN)', query: { status: { type: 'string', example: 'PROCESSING' }, userId: { type: 'string' }, limit: { type: 'integer' } } },
  'get /payouts/{id}': { summary: 'Detalle del retiro' },
  'post /payouts/{id}/cancel': { summary: 'Cancelar retiro aún no enviado (REQUESTED); el saldo vuelve' },
  'post /payouts/{id}/retry': { summary: 'Reenviar a la pasarela un retiro atascado (PLATFORM_ADMIN)' },
  'post /payouts/{id}/sandbox/complete': {
    summary: 'Pruebas: cerrar un retiro SANDBOX como si llegara el webhook',
    description: 'Solo proveedor SANDBOX; bloqueado en producción con auth activa.',
    body: { outcome: 'PAID' },
  },
  'post /payouts/webhook/{provider}': {
    summary: 'Webhook de la pasarela (sandbox | wompi), autenticado por firma',
    description:
      'sandbox: x-sandbox-signature = hex(HMAC-SHA256(PAYOUT_SANDBOX_WEBHOOK_SECRET, cuerpo)). ' +
      'wompi: X-Event-Checksum = SHA256(valores de signature.properties + timestamp + secreto de eventos). Eventos repetidos responden duplicate: true.',
    body: { eventId: 'evt-001', reference: ID, status: 'PAID' },
  },

  // KYC
  'post /users/{id}/verifications': {
    summary: 'Enviar verificación de identidad (KYC)',
    description:
      'Ley 1581: el número de documento no se guarda; solo HMAC con sal del servidor y los últimos 4. ' +
      'storagePath: foto subida con supabase-js al bucket privado (carpeta = id de Supabase Auth).',
    body: { documentType: 'CC', documentNumber: '1047000000', fullName: 'Ana Recicladora', storagePath: '<auth uid>/cedula-frente.jpg' },
  },
  'get /users/{id}/verifications': { summary: 'Verificaciones del usuario (sin hash, solo últimos 4)' },
  'get /verifications': { summary: 'Cola de verificaciones (PLATFORM_ADMIN)', query: { status: { type: 'string', example: 'PENDING' } } },
  'post /verifications/{id}/review': { summary: 'Aprobar o rechazar KYC (aprobado marca users.verified)', body: { approved: true, reason: 'Obligatorio si se rechaza' } },
  'get /verifications/{id}/document-url': { summary: 'URL firmada de 60 s de la foto del documento (requiere SUPABASE_SERVICE_ROLE_KEY)' },

  // Notificaciones, alertas y auditoría
  'get /users/{id}/notifications': { summary: 'Bandeja del usuario', query: { unreadOnly: { type: 'boolean' }, limit: { type: 'integer' } } },
  'post /notifications/{id}/read': { summary: 'Marcar notificación como leída' },
  'get /alerts': { summary: 'Alertas operativas (batería baja, disputas, rechazos, retiros fallidos)', query: { open: { type: 'boolean', example: true }, kind: { type: 'string' }, limit: { type: 'integer' } } },
  'post /alerts/{id}/resolve': { summary: 'Resolver alerta' },
  'get /admin/actions': { summary: 'Bitácora de acciones de administración (append-only)', query: { table: { type: 'string', example: 'organizations' }, targetId: { type: 'string' }, actorUserId: { type: 'string' }, limit: { type: 'integer' } } },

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
  'get /lots/{id}/inspections': { summary: 'Inspecciones del lote (auditoría y reinspecciones, con fotos)' },
  'post /lots/{id}/collect': {
    summary: 'Driver recoge el saco: precinto + geocerca de 100 m → IN_TRANSIT',
    description: 'Con auth, driverId sale del token.',
    body: { driverId: ID, sealCode: 'PS-0001A2B3C4', lat: 10.4331, lng: -75.5321 },
  },
  'post /lots/{id}/audit': {
    summary: 'Auditoría en Punto 2 o reinspección de un lote DISPUTED (aprobado → liquidación; rechazado → reversa)',
    description: 'Cada llamada queda en inspections. photos: rutas del bucket privado o URLs. Con auth, validatorId sale del token.',
    body: { validatorId: ID, approved: true, netWeightG: 8000, purity: 0.95, offendingDepositIds: [], photos: ['punto2/lote-123/bascula.jpg'], reason: 'Opcional al rechazar' },
  },
  'post /lots/{id}/settle': { summary: 'Reintentar liquidación (idempotente)' },
  'post /lots/{id}/dispute': { summary: 'Abrir disputa (se resuelve con reinspección en POST /lots/{id}/audit)', body: { reason: 'El usuario reclama el peso', actorUserId: ID } },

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
  'patch /nodes/{id}': {
    summary: 'Renombrar o mover la garita (recalcula la zona y su multiplicador)',
    description: 'lat y lng van juntas. Si no se envía zoneId, la zona se recalcula con PostGIS. 409 si la garita tiene una recolección pendiente. Queda en admin_actions (node.relocate / node.update) con la distancia movida.',
    body: { lat: 10.4236, lng: -75.5478, reason: 'La junta del barrio pidió moverla junto al parque' },
  },
  'post /nodes/{id}/activate': { summary: 'Activar nodo (genera cargo SETUP)' },
  'post /nodes/{id}/status': { summary: 'Cambiar estado del nodo', body: { status: 'MAINTENANCE' } },
  'get /nodes/{id}/events': { summary: 'Bitácora de la garita (sellados, vaciados, puerta trasera, rechazos, batería)', query: { type: { type: 'string', example: 'REAR_DOOR_OPENED' }, limit: { type: 'integer' } } },
  'get /nodes/{id}/maintenance': { summary: 'Mantenimientos de la garita' },
  'post /nodes/{id}/maintenance': { summary: 'Abrir mantenimiento (opcional: pasar el nodo a MAINTENANCE)', body: { kind: 'BATERIA', description: 'Cambio de batería', setMaintenanceStatus: true } },
  'post /nodes/maintenance/{maintenanceId}/close': { summary: 'Cerrar mantenimiento (opcional: reactivar)', body: { resolution: 'Batería reemplazada', reactivate: true } },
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
  'get /pickup-orders/{id}': { summary: 'Detalle de la orden con paradas (route_stops), lotes, precintos y coordenadas' },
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
  [/^\/auth/, 'Auth'],
  [/^\/(organizations|users\/\{id\}\/(location|availability|trust)|users(\/\{id\})?$)/, 'Identity'],
  [/verifications/, 'KYC'],
  [/payout/, 'Retiros'],
  [/notifications|^\/alerts|^\/admin/, 'Notificaciones y auditoría'],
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
      'Backend de Plastesoro. Con AUTH_ENABLED=false (hoy) todo está abierto. Con AUTH_ENABLED=true: ' +
        'Authorization: Bearer <access_token de Supabase Auth>; el rol sale de la tabla users; las canecas firman con HMAC ' +
        '(x-node-id, x-node-timestamp, x-node-signature). ' +
        'Montos en COP enteros; pesos en gramos; coordenadas lat/lng WGS84. ' +
        'Los POST aceptan el encabezado Idempotency-Key. Errores: { statusCode, message, ... }.',
    )
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'access_token de Supabase Auth' }, 'supabase')
    .build();
  const doc = SwaggerModule.createDocument(app, config);
  doc.security = [{ supabase: [] }];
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
