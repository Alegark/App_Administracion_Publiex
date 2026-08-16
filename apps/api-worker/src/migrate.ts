import type { TursoExecutor } from "./turso";

export interface Migration {
  readonly version: string;
  readonly sql: string;
}

export interface MigrationResult {
  readonly applied: readonly string[];
  readonly skipped: readonly string[];
}

const TRACKING_TABLE_SQL = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY NOT NULL,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL
)`;

export async function checksum(sql: string): Promise<string> {
  const bytes = new TextEncoder().encode(sql);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function applyMigrations(
  executor: TursoExecutor,
  migrations: readonly Migration[],
  nowIso: () => string = () => new Date().toISOString(),
): Promise<MigrationResult> {
  await executor.execute(TRACKING_TABLE_SQL);

  const existing = await executor.execute("SELECT version FROM schema_migrations");
  const appliedVersions = new Set(existing.rows.map((row) => String(row.version)));

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) {
      skipped.push(migration.version);
      continue;
    }

    await executor.execute(migration.sql);
    await executor.execute(
      "INSERT INTO schema_migrations (version, checksum, applied_at) VALUES (?, ?, ?)",
      [migration.version, await checksum(migration.sql), nowIso()],
    );
    appliedVersions.add(migration.version);
    applied.push(migration.version);
  }

  return { applied, skipped };
}
