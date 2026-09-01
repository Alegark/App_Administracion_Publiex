import { describe, expect, it, vi } from "vitest";

import type { CustomerSummary } from "@publiex/api-contract";

import {
  customerReloadQuery,
  createCustomerReloadCoordinator,
  createCustomerSearchController,
  createDebouncedQuery,
  type CustomersLoadState,
} from "./useCustomers";

const summary = (id: string): CustomerSummary => ({
  id,
  type: "persona",
  name: id,
  legal_name: null,
  trade_name: null,
  phone: null,
  order_count: 0,
  total_spend_minor: 0,
  balance_minor: 0,
  last_purchase_date: null,
  revision: 1,
  created_at: "2026-08-17T00:00:00.000Z",
  updated_at: "2026-08-17T00:00:00.000Z",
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

describe("customer reload coordinator", () => {
  it("publishes only the latest reload, including old -> new -> old", async () => {
    const oldFirst = deferred<CustomerSummary[]>();
    const newer = deferred<CustomerSummary[]>();
    const oldLatest = deferred<CustomerSummary[]>();
    const loader = vi
      .fn()
      .mockReturnValueOnce(oldFirst.promise)
      .mockReturnValueOnce(newer.promise)
      .mockReturnValueOnce(oldLatest.promise);
    const states: CustomersLoadState[] = [];
    const coordinator = createCustomerReloadCoordinator(loader, (state) => states.push(state));

    const firstReload = coordinator.reload();
    const secondReload = coordinator.reload();
    const thirdReload = coordinator.reload();

    newer.resolve([summary("new")]);
    oldFirst.resolve([summary("old-first")]);
    oldLatest.resolve([summary("old-latest")]);
    await Promise.all([firstReload, secondReload, thirdReload]);

    expect(states).toEqual([{ status: "ready", customers: [summary("old-latest")] }]);
  });

  it("ignores stale rejection while the latest reload succeeds", async () => {
    const stale = deferred<CustomerSummary[]>();
    const current = deferred<CustomerSummary[]>();
    const loader = vi.fn().mockReturnValueOnce(stale.promise).mockReturnValueOnce(current.promise);
    const states: CustomersLoadState[] = [];
    const coordinator = createCustomerReloadCoordinator(loader, (state) => states.push(state));

    const staleReload = coordinator.reload();
    const currentReload = coordinator.reload();
    stale.reject(new Error("stale failure"));
    current.resolve([summary("current")]);

    await staleReload;
    await currentReload;

    expect(states).toEqual([{ status: "ready", customers: [summary("current")] }]);
  });

  it("ignores success and rejection callbacks after unmount invalidation", async () => {
    const success = deferred<CustomerSummary[]>();
    const loader = vi.fn().mockReturnValueOnce(success.promise);
    const publish = vi.fn<(state: CustomersLoadState) => void>();
    const coordinator = createCustomerReloadCoordinator(loader, publish);

    const reload = coordinator.reload();
    coordinator.invalidate();
    success.resolve([summary("after-unmount")]);
    await reload;

    expect(publish).not.toHaveBeenCalled();
  });

  it("reactivates after StrictMode setup-cleanup-setup", async () => {
    const first = deferred<CustomerSummary[]>();
    const second = deferred<CustomerSummary[]>();
    const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const states: CustomersLoadState[] = [];
    const coordinator = createCustomerReloadCoordinator(loader, (state) => states.push(state));

    const firstReload = coordinator.reload();
    coordinator.invalidate();
    coordinator.activate();
    const secondReload = coordinator.reload();

    first.resolve([summary("stale")]);
    second.resolve([summary("current")]);
    await Promise.all([firstReload, secondReload]);

    expect(states).toEqual([{ status: "ready", customers: [summary("current")] }]);
  });

  it("publishes only the latest query when responses resolve in reverse order", async () => {
    const ana = deferred<CustomerSummary[]>();
    const maria = deferred<CustomerSummary[]>();
    const loader = vi.fn().mockReturnValueOnce(ana.promise).mockReturnValueOnce(maria.promise);
    const states: CustomersLoadState[] = [];
    const coordinator = createCustomerReloadCoordinator(loader, (state) => states.push(state));

    const anaReload = coordinator.reload({ q: "Ana" });
    const mariaReload = coordinator.reload({ q: "María" });
    maria.resolve([summary("maria")]);
    ana.resolve([summary("ana")]);
    await Promise.all([anaReload, mariaReload]);

    expect(states.at(-1)?.customers).toEqual([summary("maria")]);
    expect(loader).toHaveBeenNthCalledWith(1, { q: "Ana" });
    expect(loader).toHaveBeenNthCalledWith(2, { q: "María" });
  });

  it("forwards the cleared query to an unfiltered reload", async () => {
    const filtered = deferred<CustomerSummary[]>();
    const all = deferred<CustomerSummary[]>();
    const loader = vi.fn().mockReturnValueOnce(filtered.promise).mockReturnValueOnce(all.promise);
    const states: CustomersLoadState[] = [];
    const coordinator = createCustomerReloadCoordinator(loader, (state) => states.push(state));

    const search = coordinator.reload({ q: "Ana" });
    const clear = coordinator.reload();
    filtered.resolve([summary("ana")]);
    all.resolve([summary("all")]);
    await Promise.all([search, clear]);

    expect(states).toEqual([{ status: "ready", customers: [summary("all")] }]);
    expect(loader).toHaveBeenNthCalledWith(1, { q: "Ana" });
    expect(loader.mock.calls[1]).toEqual([]);
  });

  it("begins a query by immediately suppressing an in-flight unfiltered list", async () => {
    const unfiltered = deferred<CustomerSummary[]>();
    const filtered = deferred<CustomerSummary[]>();
    const loader = vi
      .fn()
      .mockReturnValueOnce(unfiltered.promise)
      .mockReturnValueOnce(filtered.promise);
    const states: CustomersLoadState[] = [];
    const coordinator = createCustomerReloadCoordinator(loader, (state) => states.push(state));

    const initial = coordinator.reload();
    coordinator.begin({ q: "Ana" });
    unfiltered.resolve([summary("all")]);
    await initial;
    const search = coordinator.reload({ q: "Ana" });
    filtered.resolve([summary("ana")]);
    await search;

    expect(states).toEqual([
      { status: "loading", customers: [] },
      { status: "ready", customers: [summary("ana")] },
    ]);
  });
});

describe("debounced query scheduler", () => {
  it("waits 300 ms before running the latest query", () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn();
      const debounced = createDebouncedQuery(300, run);

      debounced.schedule({ q: "Ana" });
      vi.advanceTimersByTime(299);
      expect(run).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(run).toHaveBeenCalledWith({ q: "Ana" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("replaces a pending query with the latest typed query", () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn();
      const debounced = createDebouncedQuery(300, run);

      debounced.schedule({ q: "Ana" });
      debounced.schedule({ q: "María" });
      vi.advanceTimersByTime(300);

      expect(run).toHaveBeenCalledTimes(1);
      expect(run).toHaveBeenCalledWith({ q: "María" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("sends an unfiltered request when the search is cleared", () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn();
      const debounced = createDebouncedQuery(300, run);

      debounced.schedule({ q: "Ana" });
      debounced.schedule(undefined);
      vi.advanceTimersByTime(300);

      expect(run).toHaveBeenCalledTimes(1);
      expect(run).toHaveBeenCalledWith(undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels a pending query without running it", () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn();
      const debounced = createDebouncedQuery(300, run);

      debounced.schedule({ q: "Ana" });
      debounced.cancel();
      vi.advanceTimersByTime(300);

      expect(run).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("customer search controller", () => {
  it("trims, begins immediately and reloads after the debounce", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue([]);
      const controller = createCustomerSearchController({ begin, reload, delay: 300 });

      const active = controller.type("  Ana  ");

      expect(active).toBe("Ana");
      expect(begin).toHaveBeenCalledWith({ q: "Ana" });
      expect(reload).not.toHaveBeenCalled();

      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenCalledWith({ q: "Ana" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("normalizes whitespace-only input to an unfiltered request", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue([]);
      const controller = createCustomerSearchController({ begin, reload, delay: 300 });

      expect(controller.type("   ")).toBe("");
      expect(begin).toHaveBeenCalledWith(undefined);
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenCalledWith(undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clear begins and reloads without a query", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue([]);
      const controller = createCustomerSearchController({ begin, reload, delay: 300 });

      controller.type("Ana");
      controller.clear();

      expect(begin).toHaveBeenLastCalledWith(undefined);
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenLastCalledWith(undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it("debounces rapid typing to the latest query", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue([]);
      const controller = createCustomerSearchController({ begin, reload, delay: 300 });

      controller.type("Ana");
      controller.type("María");

      expect(begin).toHaveBeenCalledTimes(2);
      expect(begin).toHaveBeenLastCalledWith({ q: "María" });

      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledWith({ q: "María" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("retry reloads with the active query", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue([]);
      const controller = createCustomerSearchController({ begin, reload, delay: 300 });

      controller.type("Ana");
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenCalledTimes(1);

      controller.retry();
      expect(reload).toHaveBeenCalledTimes(2);
      expect(reload).toHaveBeenLastCalledWith({ q: "Ana" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("publishes loading before a retry and never keeps a previous result as current", async () => {
    const first = deferred<CustomerSummary[]>();
    const retry = deferred<CustomerSummary[]>();
    const states: CustomersLoadState[] = [];
    const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(retry.promise);
    const coordinator = createCustomerReloadCoordinator(loader, (state) => states.push(state));
    const controller = createCustomerSearchController({
      begin: (query) => coordinator.begin(query),
      reload: (query) => coordinator.reload(query),
      delay: 0,
    });

    const firstRun = controller.retry();
    first.resolve([summary("ana")]);
    await firstRun;
    expect(states.at(-1)).toEqual({ status: "ready", customers: [summary("ana")] });

    const retryRun = controller.retry();
    expect(states.at(-1)).toEqual({ status: "loading", customers: [] });
    retry.resolve([summary("retry")]);
    await retryRun;

    expect(states.at(-1)).toEqual({ status: "ready", customers: [summary("retry")] });
  });

  it("builds an unfiltered query for whitespace-only terms", () => {
    expect(customerReloadQuery("  Ana  ")).toEqual({ q: "Ana" });
    expect(customerReloadQuery("   ")).toBeUndefined();
    expect(customerReloadQuery("")).toBeUndefined();
  });

  it("uses the filter-aware query builder for typing, clear and retry", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue([]);
      const buildQuery = vi.fn((term: string) =>
        term ? { q: term, balance: "positive" as const } : { balance: "positive" as const },
      );
      const controller = createCustomerSearchController({ begin, reload, buildQuery, delay: 300 });

      controller.type("Ana");
      expect(begin).toHaveBeenLastCalledWith({ q: "Ana", balance: "positive" });
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenLastCalledWith({ q: "Ana", balance: "positive" });

      controller.clear();
      expect(begin).toHaveBeenLastCalledWith({ balance: "positive" });
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenLastCalledWith({ balance: "positive" });

      controller.retry();
      expect(buildQuery).toHaveBeenLastCalledWith("");
      expect(reload).toHaveBeenLastCalledWith({ balance: "positive" });
    } finally {
      vi.useRealTimers();
    }
  });
});
