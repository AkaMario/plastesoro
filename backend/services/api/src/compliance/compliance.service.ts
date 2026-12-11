import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { DbService } from '../common/db.service.js';
import { sqlPeriod } from '../common/zod.js';

/** JSON canónico (claves ordenadas) para que el hash no dependa del orden de jsonb. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson((v as any)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v);
}

const hashOf = (content: unknown) => createHash('sha256').update(canonicalJson(content)).digest('hex');

@Injectable()
export class ComplianceService {
  constructor(private readonly db: DbService) {}

  /**
   * Certificado Ley REP (Res. 1407/2018, Ley 2232/2022) de una organización y periodo:
   * kg auditados y liquidados por polímero y por zona. Uno por organización y periodo.
   */
  async issue(organizationId: string, period: string) {
    const prev = await this.db.one(`select * from rep_certificates where organization_id = $1 and period = $2`, [organizationId, period]);
    if (prev) return prev;
    const org = await this.db.one(`select id, name, nit from organizations where id = $1`, [organizationId]);
    if (!org) throw new NotFoundException('Organización no encontrada');

    const rows = await this.db.query(
      `select coalesce(l.polymer, 'OTRO') as polymer, coalesce(z.name, 'Sin zona') as zone, coalesce(z.kind, 'SIN_ZONA') as zone_kind,
              count(*)::int as lots, sum(l.audited_net_weight_g)::bigint as grams
         from lots l join nodes n on n.id = l.node_id left join zones z on z.id = n.zone_id
        where n.organization_id = $1 and l.state = 'SETTLED' and ${sqlPeriod('l.settled_at')} = $2
        group by 1, 2, 3 order by 1, 2`,
      [organizationId, period],
    );
    const totalG = rows.reduce((s, r) => s + Number(r.grams), 0);
    if (totalG === 0) throw new UnprocessableEntityException('No hay kg liquidados para esa organización en el periodo');
    const kg = (g: number) => Math.round(g) / 1000;
    const byPolymer: Record<string, number> = {};
    const byZone: Record<string, { kind: string; kg: number }> = {};
    for (const r of rows) {
      byPolymer[r.polymer] = kg((byPolymer[r.polymer] ?? 0) * 1000 + Number(r.grams));
      const z = (byZone[r.zone] ??= { kind: r.zone_kind, kg: 0 });
      z.kg = kg(z.kg * 1000 + Number(r.grams));
    }
    const head = await this.db.one(`select hash from ledger_transactions order by seq desc limit 1`);
    const content = {
      tipo: 'CERTIFICADO_LEY_REP',
      marcoLegal: ['Resolución 1407 de 2018', 'Ley 2232 de 2022'],
      organizacion: { id: org.id, nombre: org.name, nit: org.nit },
      periodo: period,
      totalKg: kg(totalG),
      lotes: rows.reduce((s, r) => s + r.lots, 0),
      kgPorPolimero: byPolymer,
      kgPorZona: byZone,
      ledgerHash: head?.hash ?? null,
    };
    const code = `REP-${period.replace('-', '')}-${randomBytes(4).toString('hex').toUpperCase()}`;
    const r = await this.db.one(
      `insert into rep_certificates (organization_id, period, verification_code, total_kg, content, content_hash)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (organization_id, period) do nothing returning *`,
      [organizationId, period, code, content.totalKg, JSON.stringify(content), hashOf(content)],
    );
    return r ?? this.db.one(`select * from rep_certificates where organization_id = $1 and period = $2`, [organizationId, period]);
  }

  list(organizationId?: string) {
    return this.db.query(
      `select id, organization_id, period, verification_code, total_kg, content_hash, issued_at from rep_certificates
        where ($1::uuid is null or organization_id = $1) order by issued_at desc`,
      [organizationId ?? null],
    );
  }

  /** Verificación pública por código: recalcula el hash del contenido. */
  async verify(code: string) {
    const c = await this.db.one(`select * from rep_certificates where verification_code = $1`, [code]);
    if (!c) throw new NotFoundException('Certificado no encontrado');
    return { valid: hashOf(c.content) === c.content_hash, certificate: c };
  }
}
