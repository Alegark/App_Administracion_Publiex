import { describe, expect, it } from "vitest";

import { requestHash, withIdempotency } from "./idempotency";
import { IdempotencyConflictError } from "./turso";
import type { TursoExecutor } from "./turso";

function executor(): TursoExecutor & { calls: string[] } {
  const rows: Array<Record<string, unknown>> = [];
  const calls: string[] = [];
  const make = (): TursoExecutor => ({
    async execute(sql, args = []) {
      calls.push(sql);
      const upper = sql.trimStart().toUpperCase();
      if (upper.startsWith("SELECT")) {
        const [scope, key] = args as string[];
        return {
          rows: rows.filter((row) => row.scope === scope && row.key === key),
          rowsAffected: 1,
        };
      }
      if (upper.startsWith("INSERT INTO IDEMPOTENCY_KEYS")) {
        const [scope, key, actor, requestHash, , , createdAt] = args as string[];
        rows.push({
          scope,
          key,
          actor_subject: actor,
          request_hash: requestHash,
          result_json: null,
          created_at: createdAt,
        });
        return { rows: [], rowsAffected: 1 };
      }
      if (upper.startsWith("UPDATE IDEMPOTENCY_KEYS")) {
        const [resultJson, scope, key] = args as string[];
        const row = rows.find((candidate) => candidate.scope === scope && candidate.key === key);
        if (row) row.result_json = resultJson;
        return { rows: [], rowsAffected: row ? 1 : 0 };
      }
      return { rows: [], rowsAffected: 1 };
    },
  });
  const root = make() as TursoExecutor & { calls: string[] };
  root.calls = calls;
  root.transaction = async (callback) => callback(make());
  return root;
}

describe("withIdempotency", () => {
  const clock = { nowIso: () => "2026-08-17T00:00:00.000Z", uuid: () => "uuid" };

  it("reproduce el resultado para la misma clave y hash", async () => {
    const db = executor();
    const first = await withIdempotency(
      db,
      clock,
      "customers:create",
      "11111111-1111-4111-8111-111111111111",
      "owner",
      { name: "Ana" },
      async () => ({ id: "c-1" }),
    );
    const replay = await withIdempotency(
      db,
      clock,
      "customers:create",
      "11111111-1111-4111-8111-111111111111",
      "owner",
      { name: "Ana" },
      async () => ({ id: "c-2" }),
    );

    expect(first.replayed).toBe(false);
    expect(replay).toEqual({ replayed: true, value: { id: "c-1" } });
  });

  it("rechaza la misma clave con otro hash", async () => {
    const db = executor();
    await withIdempotency(
      db,
      clock,
      "customers:create",
      "22222222-2222-4222-8222-222222222222",
      "owner",
      { name: "Ana" },
      async () => ({ id: "c-1" }),
    );

    await expect(
      withIdempotency(
        db,
        clock,
        "customers:create",
        "22222222-2222-4222-8222-222222222222",
        "owner",
        { name: "Bea" },
        async () => ({ id: "c-2" }),
      ),
    ).rejects.toThrow("idempotencia");
  });

  it("relee una reserva concurrente y hace replay sin ejecutar la mutacion", async () => {
    let callbackCalls = 0;
    let selectCalls = 0;
    const awaitHash = await requestHash({ name: "Race" });
    const db: TursoExecutor = {
      async execute(sql) {
        const upper = sql.trimStart().toUpperCase();
        if (upper.startsWith("SELECT")) {
          selectCalls += 1;
          if (selectCalls === 1) return { rows: [], rowsAffected: 0 };
          return {
            rows: [
              {
                request_hash: awaitHash,
                result_json: JSON.stringify({ id: "c-race" }),
              },
            ],
            rowsAffected: 1,
          };
        }
        if (upper.startsWith("INSERT INTO IDEMPOTENCY_KEYS")) {
          throw new Error("UNIQUE constraint failed: idempotency_keys");
        }
        throw new Error(`SQL inesperado: ${sql}`);
      },
      async transaction(callback) {
        return callback(db);
      },
    };
    const result = await withIdempotency(
      db,
      clock,
      "customers:create",
      "34343434-3434-4343-8343-343434343434",
      "owner",
      { name: "Race" },
      async () => {
        callbackCalls += 1;
        return { id: "should-not-run" };
      },
    );

    expect(result).toEqual({ replayed: true, value: { id: "c-race" } });
    expect(callbackCalls).toBe(0);
    expect(selectCalls).toBe(2);
  });

  it("convierte una reserva concurrente con hash distinto en conflicto", async () => {
    let selectCalls = 0;
    const db: TursoExecutor = {
      async execute(sql) {
        const upper = sql.trimStart().toUpperCase();
        if (upper.startsWith("SELECT")) {
          selectCalls += 1;
          return selectCalls === 1
            ? { rows: [], rowsAffected: 0 }
            : {
                rows: [{ request_hash: "otro-hash", result_json: JSON.stringify({ id: "c-1" }) }],
                rowsAffected: 1,
              };
        }
        if (upper.startsWith("INSERT INTO IDEMPOTENCY_KEYS")) {
          throw new Error("UNIQUE constraint failed: idempotency_keys");
        }
        throw new Error(`SQL inesperado: ${sql}`);
      },
      async transaction(callback) {
        return callback(db);
      },
    };

    await expect(
      withIdempotency(
        db,
        clock,
        "customers:create",
        "35353535-3535-4353-8353-353535353535",
        "owner",
        { name: "Race" },
        async () => ({ id: "should-not-run" }),
      ),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });
});
