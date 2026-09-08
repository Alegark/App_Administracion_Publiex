import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";

import type { AccessIdentity } from "./access-auth";
import {
  ADMIN_ACCESS_PERMISSION,
  bootstrapOwnerAdmin,
  resolveInternalAuthorization,
} from "./internal-auth";
import type { TursoExecutor } from "./turso";

const owner: AccessIdentity = { subject: "access-owner", email: "owner@publiex.test" };

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE audit_log (
      id TEXT PRIMARY KEY NOT NULL,
      actor_subject TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      action TEXT NOT NULL,
      occurred_at TEXT NOT NULL,
      request_id TEXT NOT NULL,
      meta TEXT NULL
    );
  `);
  const migrationSql = `
    CREATE TABLE admin_users (
      id TEXT PRIMARY KEY NOT NULL,
      access_sub TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      display_name TEXT NOT NULL,
      email_snapshot TEXT NULL,
      revision INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      created_by_subject TEXT NOT NULL,
      updated_by_subject TEXT NOT NULL
    );
    CREATE TABLE roles (
      code TEXT PRIMARY KEY NOT NULL,
      display_name TEXT NOT NULL,
      is_system INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE permissions (
      code TEXT PRIMARY KEY NOT NULL,
      description TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE user_roles (
      user_id TEXT NOT NULL,
      role_code TEXT NOT NULL,
      assigned_at TEXT NOT NULL,
      assigned_by_subject TEXT NOT NULL,
      PRIMARY KEY (user_id, role_code)
    );
    CREATE TABLE role_permissions (
      role_code TEXT NOT NULL,
      permission_code TEXT NOT NULL,
      assigned_at TEXT NOT NULL,
      assigned_by_subject TEXT NOT NULL,
      PRIMARY KEY (role_code, permission_code)
    );
    INSERT INTO roles VALUES ('owner_admin', 'Administrador propietario', 1, '2026-09-08', '2026-09-08');
    INSERT INTO permissions VALUES ('admin.access', 'Acceso al administrativo', '2026-09-08', '2026-09-08');
    INSERT INTO role_permissions VALUES ('owner_admin', 'admin.access', '2026-09-08', 'system:migration');
  `;
  db.exec(migrationSql);

  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const trimmed = sql.trimStart().toUpperCase();
    if (trimmed.startsWith("SELECT") || trimmed.startsWith("WITH")) {
      const rows = db.prepare(sql).all(...(args as SQLInputValue[])) as unknown as Record<
        string,
        unknown
      >[];
      return { rows, rowsAffected: rows.length };
    }
    const result = db.prepare(sql).run(...(args as SQLInputValue[]));
    return { rows: [], rowsAffected: Number(result.changes) };
  };
  const transactionExecutor: TursoExecutor = { execute };
  return {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      db.exec("BEGIN");
      try {
        const value = await callback(transactionExecutor);
        db.exec("COMMIT");
        return value;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

const clock = {
  nowIso: () => "2026-09-08T12:00:00.000Z",
  uuid: (() => {
    let count = 0;
    return () => `id-${++count}`;
  })(),
};

describe("directorio interno de autorizacion", () => {
  it("hace bootstrap idempotente y resuelve permisos por sub de Access", async () => {
    const executor = sqliteExecutor();

    await expect(
      bootstrapOwnerAdmin(
        executor,
        { accessSub: owner.subject, displayName: "Propietario", emailSnapshot: owner.email },
        clock,
      ),
    ).resolves.toEqual({ id: "id-1", created: true });
    await expect(
      bootstrapOwnerAdmin(
        executor,
        { accessSub: owner.subject, displayName: "Otro nombre", emailSnapshot: "otro@test" },
        clock,
      ),
    ).resolves.toEqual({ id: "id-1", created: false });

    await expect(resolveInternalAuthorization(executor, owner)).resolves.toMatchObject({
      status: "authorized",
      context: {
        accessSub: owner.subject,
        userId: "id-1",
        displayName: "Propietario",
        emailSnapshot: owner.email,
        roles: ["owner_admin"],
        permissions: [ADMIN_ACCESS_PERMISSION],
      },
    });
    await expect(
      resolveInternalAuthorization(executor, { subject: "unknown", email: "owner@publiex.test" }),
    ).resolves.toEqual({ status: "forbidden" });
  });

  it("falla cerrado para un administrador deshabilitado o una base indisponible", async () => {
    const executor = sqliteExecutor();
    await bootstrapOwnerAdmin(
      executor,
      { accessSub: owner.subject, displayName: "Propietario" },
      clock,
    );
    await executor.execute("UPDATE admin_users SET status = 'disabled' WHERE access_sub = ?", [
      owner.subject,
    ]);
    await expect(resolveInternalAuthorization(executor, owner)).resolves.toEqual({
      status: "forbidden",
    });

    const unavailable: TursoExecutor = {
      execute: async () => {
        throw new Error("database down");
      },
    };
    await expect(resolveInternalAuthorization(unavailable, owner)).resolves.toEqual({
      status: "unavailable",
    });
  });
});
