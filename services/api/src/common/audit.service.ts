import { Injectable } from '@nestjs/common';
import { AccessService } from './access.service.js';
import { DbService, type Queryable } from './db.service.js';

export interface AuditEntry {
  action: string;
  table: string;
  id?: string | null;
  before?: unknown;
  after?: unknown;
}

/**
 * Bitácora append-only de acciones de configuración (admin_actions). El actor sale del
 * usuario autenticado; con auth apagada queda como 'auth-disabled'.
 */
@Injectable()
export class AuditService {
  constructor(
    private readonly db: DbService,
    private readonly access: AccessService,
  ) {}

  async record(c: Queryable | null, e: AuditEntry) {
    await (c ?? this.db.pool).query(
      `insert into admin_actions (actor_user_id, actor_label, action, target_table, target_id, before, after)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [this.access.actorUserId(), this.access.actorLabel(), e.action, e.table, e.id ?? null,
       e.before === undefined ? null : JSON.stringify(e.before), e.after === undefined ? null : JSON.stringify(e.after)],
    );
  }

  list(f: { table?: string; targetId?: string; actorUserId?: string; limit?: number }) {
    return this.db.query(
      `select * from admin_actions
        where ($1::text is null or target_table = $1) and ($2::text is null or target_id = $2)
          and ($3::uuid is null or actor_user_id = $3)
        order by id desc limit $4`,
      [f.table ?? null, f.targetId ?? null, f.actorUserId ?? null, f.limit ?? 100],
    );
  }
}
