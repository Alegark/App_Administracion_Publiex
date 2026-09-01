import { IdempotencyConflictError, inTransaction } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";

export interface IdempotentResult<T> {
  readonly value: T;
  readonly replayed: boolean;
}

export function isUuid(value: string | null): value is string {
  return (
    value !== null &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export async function requestHash(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function withIdempotency<T>(
  executor: TursoExecutor,
  clock: TursoClock,
  scope: string,
  key: string,
  actor: string,
  payload: unknown,
  callback: (transaction: TursoExecutor) => Promise<T>,
  encode: (value: T) => unknown = (value) => value,
  decode: (value: unknown) => T = (value) => value as T,
): Promise<IdempotentResult<T>> {
  const hash = await requestHash(payload);
  return inTransaction(executor, async (transaction) => {
    const readExisting = async () => {
      const result = await transaction.execute(
        "SELECT request_hash, result_json FROM idempotency_keys WHERE scope = ? AND key = ?",
        [scope, key],
      );
      return result.rows[0];
    };
    const replay = (row: Record<string, unknown>): IdempotentResult<T> => {
      if (String(row.request_hash) !== hash) throw new IdempotencyConflictError();
      if (row.result_json === null || row.result_json === undefined) {
        throw new IdempotencyConflictError();
      }
      return { value: decode(JSON.parse(String(row.result_json))), replayed: true };
    };

    const row = await readExisting();
    if (row) return replay(row);

    try {
      await transaction.execute(
        `INSERT INTO idempotency_keys
         (scope, key, actor_subject, request_hash, status, result_json, created_at)
         VALUES (?, ?, ?, ?, 'started', NULL, ?)`,
        [scope, key, actor, hash, clock.nowIso()],
      );
    } catch (error) {
      const racedRow = await readExisting();
      if (!racedRow) throw error;
      return replay(racedRow);
    }

    const value = await callback(transaction);
    await transaction.execute(
      `UPDATE idempotency_keys SET status = 'completed', result_json = ?
       WHERE scope = ? AND key = ?`,
      [JSON.stringify(encode(value)), scope, key],
    );
    return { value, replayed: false };
  });
}
