import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { PayoutMethodType, PayoutProviderName } from '@plastesoro/contracts';

export interface PayoutOrder {
  payoutId: string; // también es la referencia y la idempotency-key ante el proveedor
  amountCop: number;
  method: {
    type: PayoutMethodType;
    holderName: string;
    destination: string; // descifrado solo en memoria
    bankCode: string | null;
    accountType: string | null;
    holderDocument: string | null;
    holderDocumentType: string | null;
  };
  email: string | null;
}

export type ProviderOutcome = 'PROCESSING' | 'PAID' | 'FAILED';

export interface SubmitResult {
  outcome: ProviderOutcome;
  providerReference: string;
  failureReason?: string;
}

export interface WebhookUpdate {
  /** Nuestra referencia (payoutId) o la del proveedor. */
  reference: string;
  outcome: 'PAID' | 'FAILED';
  failureReason?: string;
}

export interface ParsedWebhook {
  dedupeKey: string;
  updates: WebhookUpdate[];
}

/** Contrato que cumple cada pasarela de dispersión. */
export interface PayoutProvider {
  readonly name: PayoutProviderName;
  readonly live: boolean;
  submit(order: PayoutOrder): Promise<SubmitResult>;
  /** Verifica la firma y traduce el evento. Lanza WebhookSignatureError si no es auténtico. */
  parseWebhook(headers: Record<string, unknown>, rawBody: Buffer, body: any): ParsedWebhook;
}

export class WebhookSignatureError extends Error {}
export class LivePayoutsBlockedError extends Error {}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a.toLowerCase(), 'utf8');
  const bb = Buffer.from(b.toLowerCase(), 'utf8');
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

// ───────────────────────── SANDBOX interno ─────────────────────────

/**
 * Pasarela simulada, sin red. submit deja el retiro en PROCESSING (o lo cierra de una vez con
 * PAYOUT_SANDBOX_AUTO_COMPLETE=true). Un destino que termina en 0000 siempre falla.
 * Webhook: header x-sandbox-signature = hex(HMAC-SHA256(PAYOUT_SANDBOX_WEBHOOK_SECRET, body)),
 * cuerpo { eventId, reference, status: "PAID" | "FAILED", reason? }.
 */
export class SandboxPayoutProvider implements PayoutProvider {
  readonly name = 'SANDBOX' as const;
  readonly live = false;

  constructor(private readonly opts: { webhookSecret: string; autoComplete: boolean }) {}

  async submit(o: PayoutOrder): Promise<SubmitResult> {
    const providerReference = `sbx_${o.payoutId}`;
    const fails = o.method.destination.endsWith('0000');
    if (!this.opts.autoComplete) return { outcome: 'PROCESSING', providerReference };
    return fails ? { outcome: 'FAILED', providerReference, failureReason: 'SANDBOX: cuenta destino rechazada' } : { outcome: 'PAID', providerReference };
  }

  sign(rawBody: string | Buffer) {
    return createHmac('sha256', this.opts.webhookSecret).update(rawBody).digest('hex');
  }

  parseWebhook(headers: Record<string, unknown>, rawBody: Buffer, body: any): ParsedWebhook {
    const sig = String(headers['x-sandbox-signature'] ?? '');
    if (!sig || !safeEqual(this.sign(rawBody), sig)) throw new WebhookSignatureError('Firma del webhook SANDBOX inválida');
    if (!body?.eventId || !body?.reference || !['PAID', 'FAILED'].includes(body?.status)) throw new WebhookSignatureError('Evento SANDBOX incompleto');
    return { dedupeKey: String(body.eventId), updates: [{ reference: String(body.reference), outcome: body.status, failureReason: body.reason }] };
  }
}

// ───────────────────────── Wompi · Pagos a Terceros ─────────────────────────

export const WOMPI_PAYOUTS_URLS = {
  sandbox: 'https://api.sandbox.payouts.wompi.co/v2',
  production: 'https://api.payouts.wompi.co/v2',
} as const;

export interface WompiConfig {
  env: string; // 'sandbox' | 'production'
  baseUrl?: string;
  apiKey?: string;
  principalUserId?: string;
  accountId?: string;
  eventsSecret?: string;
  /** UUID de Nequi y Daviplata en GET /banks de Wompi (se pagan como cuenta de ahorros). */
  bankIdNequi?: string;
  bankIdDaviplata?: string;
  /** Solo sandbox: fuerza el estado simulado de la transacción (APPROVED | FAILED). */
  sandboxStatus?: string;
  liveEnabled: boolean;
  production: boolean;
}

/** Valida la configuración y bloquea dinero real mientras PAYOUTS_LIVE_ENABLED no sea true. */
export function resolveWompiConfig(c: WompiConfig) {
  const env = (c.env || 'sandbox').toLowerCase();
  if (!['sandbox', 'production'].includes(env)) throw new Error(`WOMPI_PAYOUTS_ENV inválido: ${c.env}`);
  const baseUrl = (c.baseUrl || WOMPI_PAYOUTS_URLS[env as 'sandbox' | 'production']).replace(/\/+$/, '');
  const looksLive =
    env === 'production' ||
    !/sandbox/i.test(baseUrl) ||
    /^prod_/i.test(c.eventsSecret ?? '') ||
    /^(prv_prod|pub_prod|prod_)/i.test(c.apiKey ?? '');
  if (looksLive && !c.liveEnabled) {
    throw new LivePayoutsBlockedError(
      'Pagos reales bloqueados: se detectó URL o llave de producción de Wompi y PAYOUTS_LIVE_ENABLED no es true. Usa WOMPI_PAYOUTS_ENV=sandbox con llaves de pruebas.',
    );
  }
  const missing = (['apiKey', 'principalUserId', 'accountId', 'eventsSecret'] as const).filter((k) => !c[k]);
  if (missing.length) {
    throw new Error(`PAYOUT_PROVIDER=WOMPI requiere ${missing.map((k) => ({ apiKey: 'WOMPI_PAYOUTS_API_KEY', principalUserId: 'WOMPI_PAYOUTS_PRINCIPAL_USER_ID', accountId: 'WOMPI_PAYOUTS_ACCOUNT_ID', eventsSecret: 'WOMPI_PAYOUTS_EVENTS_SECRET' })[k]).join(', ')}`);
  }
  return { ...c, env, baseUrl, live: looksLive };
}

/** Valor de una propiedad con puntos ("transaction.status") dentro de data. */
function pick(obj: any, path: string): unknown {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

/**
 * Checksum de eventos de Wompi: SHA256(valores de signature.properties tomados de data, en
 * orden y sin separador + timestamp + secreto de eventos), en hex.
 */
export function wompiEventChecksum(body: any, secret: string): string {
  const props: string[] = body?.signature?.properties ?? [];
  const concat = props.map((p) => String(pick(body?.data, p) ?? '')).join('') + String(body?.timestamp ?? '') + secret;
  return createHash('sha256').update(concat).digest('hex');
}

export class WompiPayoutProvider implements PayoutProvider {
  readonly name = 'WOMPI' as const;
  readonly live: boolean;
  private readonly cfg: ReturnType<typeof resolveWompiConfig>;

  constructor(c: WompiConfig, private readonly fetchImpl: typeof fetch = fetch) {
    this.cfg = resolveWompiConfig(c);
    this.live = this.cfg.live;
  }

  get baseUrl() {
    return this.cfg.baseUrl;
  }

  /** Cuerpo de POST /payouts (montos en centavos). */
  buildRequest(o: PayoutOrder) {
    const m = o.method;
    const amount = o.amountCop * 100;
    const common = { name: m.holderName, email: o.email ?? undefined, amount, reference: o.payoutId };
    let tx: Record<string, unknown>;
    if (m.type === 'BRE_B') {
      tx = { ...common, key: m.destination };
    } else {
      const bankId = m.type === 'NEQUI' ? this.cfg.bankIdNequi : m.type === 'DAVIPLATA' ? this.cfg.bankIdDaviplata : m.bankCode;
      if (!bankId) throw new Error(`Falta el bankId de Wompi para ${m.type} (WOMPI_PAYOUTS_BANK_ID_${m.type})`);
      if (!m.holderDocument) throw new Error('Wompi exige el documento del titular para transferencias a cuenta');
      tx = {
        ...common,
        legalIdType: m.holderDocumentType === 'NIT' ? 'NIT' : m.holderDocumentType === 'CE' ? 'CE' : 'CC',
        legalId: m.holderDocument,
        bankId,
        accountType: m.accountType ?? 'AHORROS',
        accountNumber: m.destination,
      };
    }
    if (!this.live && this.cfg.sandboxStatus) tx.transactionStatus = this.cfg.sandboxStatus;
    return { reference: o.payoutId, accountId: this.cfg.accountId, paymentType: 'OTHER', transactions: [tx] };
  }

  async submit(o: PayoutOrder): Promise<SubmitResult> {
    const res = await this.fetchImpl(`${this.cfg.baseUrl}/payouts`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.cfg.apiKey!,
        'user-principal-id': this.cfg.principalUserId!,
        // 1–64 caracteres, letras, números y guion: el UUID del retiro sirve y hace seguros los reintentos.
        'idempotency-key': o.payoutId,
      },
      body: JSON.stringify(this.buildRequest(o)),
    });
    const text = await res.text();
    let j: any = null;
    try {
      j = text ? JSON.parse(text) : null;
    } catch {
      /* respuesta no JSON */
    }
    if (res.status === 409) return { outcome: 'PROCESSING', providerReference: o.payoutId }; // ya enviado (idempotencia)
    if (res.status >= 500 || res.status === 429) throw new Error(`Wompi respondió ${res.status}`); // reintento
    if (!res.ok) return { outcome: 'FAILED', providerReference: o.payoutId, failureReason: `Wompi ${res.status}: ${String(j?.error?.reason ?? j?.message ?? text).slice(0, 300)}` };
    const data = j?.data ?? j ?? {};
    return { outcome: 'PROCESSING', providerReference: String(data.payoutId ?? data.id ?? o.payoutId) };
  }

  parseWebhook(headers: Record<string, unknown>, _rawBody: Buffer, body: any): ParsedWebhook {
    const got = String(headers['x-event-checksum'] ?? body?.signature?.checksum ?? '');
    if (!got || !Array.isArray(body?.signature?.properties) || !safeEqual(wompiEventChecksum(body, this.cfg.eventsSecret!), got)) {
      throw new WebhookSignatureError('Checksum del evento de Wompi inválido');
    }
    const updates: WebhookUpdate[] = [];
    if (body.event === 'transaction.updated') {
      const t = body.data?.transaction ?? {};
      const outcome = t.status === 'APPROVED' ? 'PAID' : ['FAILED', 'CANCELLED', 'REJECTED'].includes(t.status) ? 'FAILED' : null;
      if (outcome && (t.reference || t.payoutId)) {
        updates.push({ reference: String(t.reference ?? t.payoutId), outcome, failureReason: outcome === 'FAILED' ? `Wompi ${t.status}${t.failureReason ? `: ${t.failureReason}` : ''}` : undefined });
      }
    } else if (body.event === 'payout.updated') {
      const p = body.data?.payout ?? {};
      if (p.status === 'REJECTED' && (p.reference || p.id)) updates.push({ reference: String(p.reference ?? p.id), outcome: 'FAILED', failureReason: 'Wompi: lote rechazado' });
    }
    return { dedupeKey: got.toLowerCase(), updates };
  }
}
