import { describe, expect, it, vi } from "vitest";

import type { CustomerNote } from "@publiex/api-contract";

import {
  customerNotesStateForView,
  createCustomerNotesCoordinator,
  formatCustomerNoteTimestamp,
  normalizeCustomerNoteText,
  prepareCustomerNoteCreate,
  prepareCustomerNoteEdit,
  type CustomerNotesState,
} from "./customer-notes";

const note = (
  id: string,
  createdAt: string,
  overrides: Partial<CustomerNote> = {},
): CustomerNote => ({
  id,
  customer_id: "customer-1",
  text: `Nota ${id}`,
  is_important: false,
  revision: 1,
  created_by: "user-1",
  created_at: createdAt,
  updated_at: createdAt,
  ...overrides,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function apiMock() {
  return {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  };
}

describe("customer notes coordinator", () => {
  it("loads on demand and sorts notes newest first", async () => {
    const request = deferred<CustomerNote[]>();
    const api = apiMock();
    api.list.mockReturnValueOnce(request.promise);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    const load = coordinator.load("customer-1");

    expect(api.list).toHaveBeenCalledWith("customer-1");
    expect(states).toEqual([{ status: "loading", notes: [] }]);
    request.resolve([
      note("old", "2026-08-17T09:00:00.000Z"),
      note("new", "2026-08-17T12:00:00.000Z"),
    ]);
    await load;

    expect(states.at(-1)).toEqual({
      status: "ready",
      notes: [note("new", "2026-08-17T12:00:00.000Z"), note("old", "2026-08-17T09:00:00.000Z")],
    });
  });

  it("publishes only the latest customer when loads resolve in reverse order", async () => {
    const first = deferred<CustomerNote[]>();
    const second = deferred<CustomerNote[]>();
    const api = apiMock();
    api.list.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    const loadA = coordinator.load("customer-a");
    const loadB = coordinator.load("customer-b");
    second.resolve([note("b", "2026-08-17T12:00:00.000Z")]);
    first.resolve([note("a", "2026-08-17T12:00:00.000Z")]);
    await Promise.all([loadA, loadB]);

    expect(states.at(-1)?.status).toBe("ready");
    expect(states.at(-1)?.notes.map((entry) => entry.id)).toEqual(["b"]);
  });

  it("ignores load completion after invalidation", async () => {
    const request = deferred<CustomerNote[]>();
    const api = apiMock();
    api.list.mockReturnValueOnce(request.promise);
    const publish = vi.fn<(state: CustomerNotesState) => void>();
    const coordinator = createCustomerNotesCoordinator(api, publish);

    const load = coordinator.load("customer-1");
    coordinator.invalidate();
    request.resolve([note("a", "2026-08-17T12:00:00.000Z")]);
    await load;

    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith({ status: "loading", notes: [] });
  });

  it("ignores a rejected load after invalidation", async () => {
    const request = deferred<CustomerNote[]>();
    const api = apiMock();
    api.list.mockReturnValueOnce(request.promise);
    const publish = vi.fn<(state: CustomerNotesState) => void>();
    const coordinator = createCustomerNotesCoordinator(api, publish);

    const load = coordinator.load("customer-1");
    coordinator.invalidate();
    request.reject(new Error("network"));

    await expect(load).resolves.toBeUndefined();
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith({ status: "loading", notes: [] });
  });

  it("prepends a created note and keeps the list ready", async () => {
    const api = apiMock();
    api.list.mockResolvedValue([note("old", "2026-08-17T09:00:00.000Z")]);
    const created = note("new", "2026-08-17T12:00:00.000Z", { text: "Llamar" });
    api.create.mockResolvedValue(created);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await coordinator.load("customer-1");
    await coordinator.create("customer-1", { text: "Llamar", is_important: false });

    expect(api.create).toHaveBeenCalledWith("customer-1", {
      text: "Llamar",
      is_important: false,
    });
    expect(states.at(-1)?.notes.map((entry) => entry.id)).toEqual(["new", "old"]);
  });

  it("replaces an edited note by id and preserves the remaining order", async () => {
    const api = apiMock();
    api.list.mockResolvedValue([
      note("newer", "2026-08-17T12:00:00.000Z"),
      note("older", "2026-08-17T09:00:00.000Z"),
    ]);
    const updated = note("older", "2026-08-17T09:00:00.000Z", {
      text: "Editada",
      is_important: true,
      revision: 2,
    });
    api.update.mockResolvedValue(updated);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await coordinator.load("customer-1");
    await coordinator.update("customer-1", note("older", "2026-08-17T09:00:00.000Z"), {
      text: "Editada",
      is_important: true,
    });

    expect(api.update).toHaveBeenCalledWith("customer-1", "older", 1, {
      text: "Editada",
      is_important: true,
    });
    expect(states.at(-1)?.notes).toEqual([note("newer", "2026-08-17T12:00:00.000Z"), updated]);
  });

  it("does not start a save for a customer that is no longer selected", async () => {
    const first = deferred<CustomerNote[]>();
    const second = deferred<CustomerNote[]>();
    const api = apiMock();
    api.list.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    const loadA = coordinator.load("customer-a");
    const loadB = coordinator.load("customer-b");
    second.resolve([]);
    first.resolve([]);
    await Promise.all([loadA, loadB]);

    await expect(
      coordinator.create("customer-a", { text: "Llamar", is_important: false }),
    ).resolves.toBeNull();
    expect(api.create).not.toHaveBeenCalled();
    expect(states.at(-1)?.status).toBe("ready");
  });

  it("ignores a created note that resolves after invalidation", async () => {
    const createRequest = deferred<CustomerNote>();
    const api = apiMock();
    api.list.mockResolvedValue([]);
    api.create.mockReturnValueOnce(createRequest.promise);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await coordinator.load("customer-1");
    const create = coordinator.create("customer-1", { text: "Llamar", is_important: false });
    coordinator.invalidate();
    createRequest.resolve(note("new", "2026-08-17T12:00:00.000Z"));

    await expect(create).resolves.toBeNull();
    expect(states.at(-1)).toEqual({ status: "ready", notes: [] });
  });

  it("ignores a rejected update after invalidation", async () => {
    const updateRequest = deferred<CustomerNote>();
    const api = apiMock();
    const existing = note("note-1", "2026-08-17T12:00:00.000Z");
    api.list.mockResolvedValue([existing]);
    api.update.mockReturnValueOnce(updateRequest.promise);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await coordinator.load("customer-1");
    const update = coordinator.update("customer-1", existing, { text: "Editada" });
    coordinator.invalidate();
    updateRequest.reject(new Error("network"));

    await expect(update).resolves.toBeNull();
    expect(states.at(-1)).toEqual({ status: "ready", notes: [existing] });
  });

  it("ignores an updated note that resolves after invalidation", async () => {
    const updateRequest = deferred<CustomerNote>();
    const api = apiMock();
    const existing = note("note-1", "2026-08-17T12:00:00.000Z");
    api.list.mockResolvedValue([existing]);
    api.update.mockReturnValueOnce(updateRequest.promise);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await coordinator.load("customer-1");
    const update = coordinator.update("customer-1", existing, { text: "Editada" });
    coordinator.invalidate();
    updateRequest.resolve({ ...existing, text: "Editada", revision: 2 });

    await expect(update).resolves.toBeNull();
    expect(states.at(-1)).toEqual({ status: "ready", notes: [existing] });
  });

  it("ignores a rejected create after invalidation", async () => {
    const createRequest = deferred<CustomerNote>();
    const api = apiMock();
    api.list.mockResolvedValue([]);
    api.create.mockReturnValueOnce(createRequest.promise);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await coordinator.load("customer-1");
    const create = coordinator.create("customer-1", { text: "Llamar", is_important: false });
    coordinator.invalidate();
    createRequest.reject(new Error("network"));

    await expect(create).resolves.toBeNull();
    expect(states.at(-1)).toEqual({ status: "ready", notes: [] });
  });

  it("publishes error and recovers on retry", async () => {
    const api = apiMock();
    api.list.mockRejectedValueOnce(new Error("network"));
    api.list.mockResolvedValueOnce([note("a", "2026-08-17T12:00:00.000Z")]);
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await expect(coordinator.load("customer-1")).rejects.toThrow("network");
    expect(states.at(-1)).toEqual({ status: "error", notes: [] });

    await coordinator.load("customer-1");
    expect(states.at(-1)?.status).toBe("ready");
  });

  it("keeps the current list after a failed create", async () => {
    const api = apiMock();
    api.list.mockResolvedValue([note("old", "2026-08-17T09:00:00.000Z")]);
    api.create.mockRejectedValue(new Error("network"));
    const states: CustomerNotesState[] = [];
    const coordinator = createCustomerNotesCoordinator(api, (state) => states.push(state));

    await coordinator.load("customer-1");
    await expect(
      coordinator.create("customer-1", { text: "Llamar", is_important: false }),
    ).rejects.toThrow("network");

    expect(states.at(-1)).toEqual({
      status: "ready",
      notes: [note("old", "2026-08-17T09:00:00.000Z")],
    });
  });
});

describe("customer note text helpers", () => {
  it("never exposes notes owned by a previous customer", () => {
    const previous = {
      status: "ready" as const,
      notes: [note("private", "2026-08-17T12:00:00.000Z")],
    };

    expect(customerNotesStateForView("customer-a", "customer-b", previous)).toEqual({
      status: "loading",
      notes: [],
    });
    expect(customerNotesStateForView("customer-a", "customer-a", previous)).toBe(previous);
  });

  it("normalizes whitespace and builds create payloads with trimmed text", () => {
    expect(normalizeCustomerNoteText("  Llamar el lunes  ")).toBe("Llamar el lunes");
    expect(prepareCustomerNoteCreate("  Llamar  ", true)).toEqual({
      text: "Llamar",
      is_important: true,
    });
  });

  it("sends only changed fields when editing", () => {
    const current = note("note-1", "2026-08-17T12:00:00.000Z");

    expect(prepareCustomerNoteEdit(current, "Nuevo texto", false)).toEqual({ text: "Nuevo texto" });
    expect(prepareCustomerNoteEdit(current, "Nota note-1", true)).toEqual({ is_important: true });
    expect(prepareCustomerNoteEdit(current, "Nota note-1", false)).toBeNull();
  });

  it("formats ISO timestamps for compact display", () => {
    expect(formatCustomerNoteTimestamp("2026-08-17T12:05:09.000Z")).toBe("2026-08-17 12:05");
  });
});
