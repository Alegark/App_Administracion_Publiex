import type { SqlRow, TursoExecutor } from "./turso";

export interface Migration {
  readonly version: string;
  readonly sql: string;
}

export interface MigrationResult {
  readonly applied: readonly string[];
  readonly skipped: readonly string[];
}

export interface MigrationPlan {
  readonly applied: readonly string[];
  readonly pending: readonly string[];
}

export class MigrationDriftError extends Error {
  readonly version: string;
  readonly expectedChecksum: string;
  readonly actualChecksum: string;

  constructor(version: string, expectedChecksum: string, actualChecksum: string) {
    super(
      actualChecksum
        ? `Migracion ${version} tiene un checksum distinto al esperado.`
        : `La base contiene una migracion desconocida: ${version}.`,
    );
    this.name = "MigrationDriftError";
    this.version = version;
    this.expectedChecksum = expectedChecksum;
    this.actualChecksum = actualChecksum;
  }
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

export function splitMigrationStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let quote: "'" | '"' | undefined;
  let lineComment = false;
  let blockComment = false;

  for (let index = 0; index < sql.length; index += 1) {
    const character = sql[index] ?? "";
    const next = sql[index + 1] ?? "";

    if (lineComment) {
      current += character;
      if (character === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      current += character;
      if (character === "*" && next === "/") {
        current += next;
        index += 1;
        blockComment = false;
      }
      continue;
    }
    if (quote) {
      current += character;
      if (character === quote) {
        if (next === quote) {
          current += next;
          index += 1;
        } else {
          quote = undefined;
        }
      }
      continue;
    }
    if (character === "-" && next === "-") {
      current += character + next;
      index += 1;
      lineComment = true;
      continue;
    }
    if (character === "/" && next === "*") {
      current += character + next;
      index += 1;
      blockComment = true;
      continue;
    }
    if (character === "'" || character === '"') {
      current += character;
      quote = character;
      continue;
    }
    if (character === ";") {
      if (current.trim()) statements.push(current.trim());
      current = "";
      continue;
    }
    current += character;
  }

  if (current.trim()) statements.push(current.trim());
  return statements;
}

function validateMigrationSet(migrations: readonly Migration[]): void {
  const versions = new Set<string>();
  for (const migration of migrations) {
    if (!/^\d{4}$/.test(migration.version) || versions.has(migration.version)) {
      throw new Error(`Conjunto de migraciones invalido: ${migration.version}`);
    }
    versions.add(migration.version);
  }
}

async function expectedChecksums(migrations: readonly Migration[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  for (const migration of migrations) result.set(migration.version, await checksum(migration.sql));
  return result;
}

async function readExistingMigrations(executor: TursoExecutor): Promise<SqlRow[]> {
  const table = await executor.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations' LIMIT 1",
  );
  if (table.rows.length === 0) return [];
  const existing = await executor.execute("SELECT version, checksum FROM schema_migrations");
  return [...existing.rows];
}

export async function planMigrations(
  executor: TursoExecutor,
  migrations: readonly Migration[],
): Promise<MigrationPlan> {
  validateMigrationSet(migrations);
  const checksums = await expectedChecksums(migrations);
  const rows = await readExistingMigrations(executor);
  const applied = new Set<string>();
  for (const row of rows) {
    const version = String(row.version ?? "");
    const actual = String(row.checksum ?? "");
    const expected = checksums.get(version);
    // Se permiten conjuntos parciales en pruebas/backfills; el migrador de
    // staging siempre carga el conjunto completo y valida todas sus versiones.
    if (!expected) continue;
    if (actual !== expected) throw new MigrationDriftError(version, expected, actual);
    applied.add(version);
  }
  return {
    applied: migrations
      .filter((migration) => applied.has(migration.version))
      .map((migration) => migration.version),
    pending: migrations
      .filter((migration) => !applied.has(migration.version))
      .map((migration) => migration.version),
  };
}

export async function applyMigrations(
  executor: TursoExecutor,
  migrations: readonly Migration[],
  nowIso: () => string = () => new Date().toISOString(),
): Promise<MigrationResult> {
  await executor.execute(TRACKING_TABLE_SQL);

  const plan = await planMigrations(executor, migrations);
  const appliedVersions = new Set(plan.applied);

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) {
      skipped.push(migration.version);
      continue;
    }

    for (const statement of splitMigrationStatements(migration.sql)) {
      await executor.execute(statement);
    }
    await executor.execute(
      "INSERT INTO schema_migrations (version, checksum, applied_at) VALUES (?, ?, ?)",
      [migration.version, await checksum(migration.sql), nowIso()],
    );
    appliedVersions.add(migration.version);
    applied.push(migration.version);
  }

  return { applied, skipped };
}
