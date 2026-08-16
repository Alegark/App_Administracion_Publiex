import { connect } from "@tursodatabase/serverless";

import type { ExecuteResult, SqlRow, TursoExecutor } from "./turso";

export function createTursoExecutor(url: string, authToken: string): TursoExecutor {
  const connection = connect({ url, authToken });

  return {
    async execute(sql: string, args: readonly unknown[] = []): Promise<ExecuteResult> {
      const trimmed = sql.trimStart().toUpperCase();
      if (trimmed.startsWith("SELECT")) {
        const rows = (await connection.all(sql, ...(args as unknown[]))) as readonly SqlRow[];

        return { rows, rowsAffected: rows.length };
      }

      const result = (await connection.run(sql, ...(args as unknown[]))) as {
        readonly changes?: number;
      };

      return {
        rows: [],
        rowsAffected: Number(result.changes ?? 0),
      };
    },
  };
}
