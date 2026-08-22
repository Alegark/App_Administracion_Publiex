import { beforeEach, describe, expect, it, vi } from "vitest";

import { connect } from "@tursodatabase/serverless";

import { createTursoExecutor } from "./turso-executor";

vi.mock("@tursodatabase/serverless", () => ({
  connect: vi.fn(),
}));

const mockedConnect = vi.mocked(connect);

describe("createTursoExecutor", () => {
  beforeEach(() => {
    mockedConnect.mockReset();
  });

  it("normaliza filas posicionales transaccionales por nombre y conserva SELECT externo", async () => {
    const transactionExecute = vi.fn().mockResolvedValue({
      columns: ["id", "revision"],
      rows: [["campaign-1", 4]],
      rowsAffected: 1,
    });
    const connection = {
      all: vi.fn().mockResolvedValue([{ id: "outside", revision: 7 }]),
      run: vi.fn(),
      transactionAsync: vi.fn(
        (callback: (tx: unknown) => Promise<unknown>) => async () =>
          callback({ execute: transactionExecute }),
      ),
    };
    mockedConnect.mockReturnValue(connection as never);

    const executor = createTursoExecutor("libsql://test", "token");
    const outside = await executor.execute("SELECT id, revision FROM campaigns");
    const inside = await executor.transaction!(async (transaction) =>
      transaction.execute("SELECT id, revision FROM campaigns"),
    );

    expect(outside.rows).toEqual([{ id: "outside", revision: 7 }]);
    expect(inside.rows).toEqual([{ id: "campaign-1", revision: 4 }]);
    expect(transactionExecute).toHaveBeenCalledWith("SELECT id, revision FROM campaigns", []);
  });

  it("mantiene filas transaccionales que ya vienen como objetos", async () => {
    const objectRow = { id: "campaign-2", revision: 5 };
    const connection = {
      all: vi.fn(),
      run: vi.fn(),
      transactionAsync: vi.fn(
        (callback: (tx: unknown) => Promise<unknown>) => async () =>
          callback({
            execute: vi.fn().mockResolvedValue({
              columns: ["id", "revision"],
              rows: [objectRow],
              rowsAffected: 1,
            }),
          }),
      ),
    };
    mockedConnect.mockReturnValue(connection as never);

    const executor = createTursoExecutor("libsql://test", "token");
    const result = await executor.transaction!(async (transaction) =>
      transaction.execute("SELECT id, revision FROM campaigns"),
    );

    expect(result.rows[0]).toBe(objectRow);
  });
});
