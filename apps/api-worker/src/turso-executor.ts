import { connect } from "@tursodatabase/serverless";

import type { ExecuteResult, SqlRow, TursoExecutor } from "./turso";

interface TransactionResult {
  readonly columns?: readonly unknown[];
  readonly rows?: readonly unknown[];
  readonly rowsAffected?: number;
}

function columnName(column: unknown): string | undefined {
  if (typeof column === "string") return column;
  if (!column || typeof column !== "object") return undefined;

  const name = (column as { readonly name?: unknown }).name;
  return typeof name === "string" ? name : undefined;
}

function normalizeTransactionRows(result: TransactionResult): readonly SqlRow[] {
  const rows = result.rows ?? [];
  const columns = (result.columns ?? []).map(columnName);

  return rows.map((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      return row as SqlRow;
    }

    if (!Array.isArray(row) || columns.length === 0) {
      return row as SqlRow;
    }

    const normalized: Record<string, unknown> = {};
    columns.forEach((column, index) => {
      if (column) normalized[column] = row[index];
    });
    return normalized;
  });
}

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
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>): Promise<T> {
      const transaction = connection.transactionAsync(async (tx) => {
        const transactionExecutor: TursoExecutor = {
          async execute(sql: string, args: readonly unknown[] = []) {
            const result = (await tx.execute(sql, args as unknown[])) as TransactionResult;
            const rows = normalizeTransactionRows(result);
            return {
              rows,
              rowsAffected: Number(result.rowsAffected ?? rows.length),
            };
          },
          async transaction<T>(nestedCallback: (executor: TursoExecutor) => Promise<T>) {
            return nestedCallback(transactionExecutor);
          },
        };
        return callback(transactionExecutor);
      });
      return transaction();
    },
  };
}
