// Contrato server-side de acceso a Turso. El Worker nunca recibe credenciales
// de la base; el ejecutor real se construye desde los secretos del entorno.

export interface SqlRow {
  readonly [column: string]: unknown;
}

export interface ExecuteResult {
  readonly rows: readonly SqlRow[];
  readonly rowsAffected: number;
}

export interface TursoExecutor {
  execute(sql: string, args?: readonly unknown[]): Promise<ExecuteResult>;
}

export interface TursoClock {
  nowIso(): string;
  uuid(): string;
}

export const systemClock: TursoClock = {
  nowIso: () => new Date().toISOString(),
  uuid: () => crypto.randomUUID(),
};

export class TursoUnavailableError extends Error {
  constructor() {
    super("La base de datos no esta disponible.");
    this.name = "TursoUnavailableError";
  }
}

export class RevisionConflictError extends Error {
  constructor() {
    super("El registro fue modificado por otra operacion.");
    this.name = "RevisionConflictError";
  }
}

export interface SettingSnapshot {
  readonly key: string;
  readonly value: string;
  readonly revision: number;
}

export class SettingsRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async get(key: string): Promise<SettingSnapshot | undefined> {
    const result = await this.executor.execute(
      "SELECT value, revision FROM app_settings WHERE key = ?",
      [key],
    );
    const row = result.rows[0];
    if (!row) return undefined;

    return {
      key,
      value: String(row.value),
      revision: Number(row.revision),
    };
  }

  async put(
    key: string,
    value: string,
    actor: string,
    requestId: string,
  ): Promise<SettingSnapshot> {
    const now = this.clock.nowIso();
    const existing = await this.get(key);

    if (existing) {
      const update = await this.executor.execute(
        `UPDATE app_settings
         SET value = ?, revision = revision + 1, updated_at = ?, updated_by = ?
         WHERE key = ? AND revision = ?`,
        [value, now, actor, key, existing.revision],
      );
      if (update.rowsAffected !== 1) throw new RevisionConflictError();

      const revision = existing.revision + 1;
      await this.audit(actor, key, "update", requestId, now);
      return { key, value, revision };
    }

    const insert = await this.executor.execute(
      `INSERT INTO app_settings (key, value, revision, updated_at, updated_by)
       VALUES (?, ?, 1, ?, ?)`,
      [key, value, now, actor],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();

    await this.audit(actor, key, "create", requestId, now);
    return { key, value, revision: 1 };
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "create" | "update",
    requestId: string,
    occurredAt: string,
  ): Promise<void> {
    await this.executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "app_settings", entityId, action, occurredAt, requestId],
    );
  }
}
