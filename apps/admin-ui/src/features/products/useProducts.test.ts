import { describe, expect, it, vi } from "vitest";

import type { ProductSummary } from "@publiex/api-contract";

import {
  createDebouncedRequest,
  createProductSearchController,
  createProductsReloadCoordinator,
  productListRequest,
  replaceProductInState,
  type ProductsLoadState,
} from "./useProducts";

const summary = (id: string): ProductSummary => ({
  id,
  category_id: "category-1",
  name: id,
  slug: id,
  base_price_minor_usd: 0,
  is_active: true,
  is_web_visible: false,
  web_available_quantity: null,
  revision: 1,
  created_at: "2026-08-21T00:00:00.000Z",
  updated_at: "2026-08-21T00:00:00.000Z",
  variant_count: 0,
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

describe("products reload coordinator", () => {
  it("publishes only the latest reload, including old -> new -> old", async () => {
    const oldFirst = deferred<{ products: ProductSummary[]; total: number }>();
    const newer = deferred<{ products: ProductSummary[]; total: number }>();
    const oldLatest = deferred<{ products: ProductSummary[]; total: number }>();
    const loader = vi
      .fn()
      .mockReturnValueOnce(oldFirst.promise)
      .mockReturnValueOnce(newer.promise)
      .mockReturnValueOnce(oldLatest.promise);
    const states: ProductsLoadState[] = [];
    const coordinator = createProductsReloadCoordinator(loader, (state) => states.push(state));

    const first = coordinator.reload({ offset: 0 });
    const second = coordinator.reload({ offset: 12 });
    const third = coordinator.reload({ offset: 24 });

    newer.resolve({ products: [summary("new")], total: 30 });
    oldFirst.resolve({ products: [summary("old-first")], total: 30 });
    oldLatest.resolve({ products: [summary("old-latest")], total: 30 });
    await Promise.all([first, second, third]);

    expect(states).toEqual([{ status: "ready", products: [summary("old-latest")], total: 30 }]);
  });

  it("ignores stale rejection while the latest reload succeeds", async () => {
    const stale = deferred<{ products: ProductSummary[]; total: number }>();
    const current = deferred<{ products: ProductSummary[]; total: number }>();
    const loader = vi.fn().mockReturnValueOnce(stale.promise).mockReturnValueOnce(current.promise);
    const states: ProductsLoadState[] = [];
    const coordinator = createProductsReloadCoordinator(loader, (state) => states.push(state));

    const staleReload = coordinator.reload({ offset: 0 });
    const currentReload = coordinator.reload({ offset: 12 });
    stale.reject(new Error("stale failure"));
    current.resolve({ products: [summary("current")], total: 1 });

    await staleReload;
    await currentReload;

    expect(states).toEqual([{ status: "ready", products: [summary("current")], total: 1 }]);
  });

  it("ignores success and rejection callbacks after unmount invalidation", async () => {
    const success = deferred<{ products: ProductSummary[]; total: number }>();
    const loader = vi.fn().mockReturnValueOnce(success.promise);
    const publish = vi.fn<(state: ProductsLoadState) => void>();
    const coordinator = createProductsReloadCoordinator(loader, publish);

    const reload = coordinator.reload({ offset: 0 });
    coordinator.invalidate();
    success.resolve({ products: [summary("after-unmount")], total: 1 });
    await reload;

    expect(publish).not.toHaveBeenCalled();
  });

  it("reactivates after StrictMode setup-cleanup-setup", async () => {
    const first = deferred<{ products: ProductSummary[]; total: number }>();
    const second = deferred<{ products: ProductSummary[]; total: number }>();
    const loader = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const states: ProductsLoadState[] = [];
    const coordinator = createProductsReloadCoordinator(loader, (state) => states.push(state));

    const firstReload = coordinator.reload({ offset: 0 });
    coordinator.invalidate();
    coordinator.activate();
    const secondReload = coordinator.reload({ offset: 0 });

    first.resolve({ products: [summary("stale")], total: 1 });
    second.resolve({ products: [summary("current")], total: 1 });
    await Promise.all([firstReload, secondReload]);

    expect(states).toEqual([{ status: "ready", products: [summary("current")], total: 1 }]);
  });

  it("publishes only the latest query when responses resolve in reverse order", async () => {
    const ana = deferred<{ products: ProductSummary[]; total: number }>();
    const maria = deferred<{ products: ProductSummary[]; total: number }>();
    const loader = vi.fn().mockReturnValueOnce(ana.promise).mockReturnValueOnce(maria.promise);
    const states: ProductsLoadState[] = [];
    const coordinator = createProductsReloadCoordinator(loader, (state) => states.push(state));

    const anaReload = coordinator.reload(productListRequest("Ana", 0, "todos"));
    const mariaReload = coordinator.reload(productListRequest("María", 0, "todos"));
    maria.resolve({ products: [summary("maria")], total: 1 });
    ana.resolve({ products: [summary("ana")], total: 1 });
    await Promise.all([anaReload, mariaReload]);

    expect(states.at(-1)?.products).toEqual([summary("maria")]);
    expect(loader).toHaveBeenNthCalledWith(1, { q: "Ana", offset: 0, webVisible: undefined });
    expect(loader).toHaveBeenNthCalledWith(2, { q: "María", offset: 0, webVisible: undefined });
  });

  it("begins a query by publishing loading while keeping the last known total", async () => {
    const unfiltered = deferred<{ products: ProductSummary[]; total: number }>();
    const filtered = deferred<{ products: ProductSummary[]; total: number }>();
    const loader = vi
      .fn()
      .mockReturnValueOnce(unfiltered.promise)
      .mockReturnValueOnce(filtered.promise);
    const states: ProductsLoadState[] = [];
    const coordinator = createProductsReloadCoordinator(loader, (state) => states.push(state));
    const initialRequest = productListRequest("", 0, "todos");

    const initial = coordinator.reload(initialRequest);
    unfiltered.resolve({ products: [summary("all")], total: 25 });
    await initial;

    const nextRequest = productListRequest("Ana", 0, "todos");
    coordinator.begin(nextRequest);
    const search = coordinator.reload(nextRequest);
    filtered.resolve({ products: [], total: 0 });
    await search;

    expect(states).toEqual([
      { status: "ready", products: [summary("all")], total: 25 },
      { status: "loading", products: [], total: 25 },
      { status: "ready", products: [], total: 0 },
    ]);
  });

  it("publishes error for the latest failed request only", async () => {
    const failing = deferred<{ products: ProductSummary[]; total: number }>();
    const loader = vi.fn().mockReturnValueOnce(failing.promise);
    const states: ProductsLoadState[] = [];
    const coordinator = createProductsReloadCoordinator(loader, (state) => states.push(state));

    const reload = coordinator.reload({ offset: 12 });
    failing.reject(new Error("network"));
    await reload;

    expect(states).toEqual([{ status: "error", products: [], total: 0 }]);
  });
});

describe("product replacement and active visibility", () => {
  it("removes a product from web/internal filters when its visibility changes", () => {
    const webProduct = summary("web");
    const internalProduct = summary("internal");

    const webResult = replaceProductInState(
      { status: "ready", products: [webProduct], total: 1 },
      { ...webProduct, is_web_visible: false },
      "web",
    );
    const internalResult = replaceProductInState(
      { status: "ready", products: [internalProduct], total: 1 },
      { ...internalProduct, is_web_visible: true },
      "interno",
    );

    expect(webResult).toEqual({ status: "ready", products: [], total: 0 });
    expect(internalResult).toEqual({ status: "ready", products: [], total: 0 });
  });

  it("replaces the product without removing it from Todos", () => {
    const current = summary("all");
    const updated = { ...current, is_web_visible: true, revision: 2 };

    expect(
      replaceProductInState({ status: "ready", products: [current], total: 1 }, updated, "todos"),
    ).toEqual({ status: "ready", products: [updated], total: 1 });
  });

  it("preserves state identity for errors and products outside the current page", () => {
    const current = summary("current");
    const errorState: ProductsLoadState = { status: "error", products: [], total: 0 };
    const readyState: ProductsLoadState = { status: "ready", products: [current], total: 1 };
    const updated = { ...current, revision: 2 };

    expect(replaceProductInState(errorState, updated, "todos")).toBe(errorState);
    expect(replaceProductInState(readyState, { ...updated, id: "missing" }, "todos")).toBe(
      readyState,
    );
  });

  it("keeps null and zero availability in Por encargo but removes positive quantities", () => {
    const nullQuantity = summary("null-quantity");
    const zeroQuantity = { ...summary("zero-quantity"), web_available_quantity: 0 };
    const available = { ...summary("available"), web_available_quantity: 4 };

    const nullResult = replaceProductInState(
      { status: "ready", products: [nullQuantity], total: 1 },
      { ...nullQuantity, revision: 2 },
      "encargo",
    );
    const zeroResult = replaceProductInState(
      { status: "ready", products: [zeroQuantity], total: 1 },
      { ...zeroQuantity, revision: 2 },
      "encargo",
    );
    const availableResult = replaceProductInState(
      { status: "ready", products: [available], total: 1 },
      { ...available, web_available_quantity: 5 },
      "encargo",
    );

    expect(nullResult.products).toEqual([{ ...nullQuantity, revision: 2 }]);
    expect(zeroResult.products).toEqual([{ ...zeroQuantity, revision: 2 }]);
    expect(availableResult).toEqual({ status: "ready", products: [], total: 0 });
  });
});

describe("debounced request scheduler", () => {
  it("waits 300 ms before running the latest request", () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn();
      const debounced = createDebouncedRequest(300, run);

      debounced.schedule({ offset: 0 });
      vi.advanceTimersByTime(299);
      expect(run).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(run).toHaveBeenCalledWith({ offset: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("replaces a pending request with the latest typed request", () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn();
      const debounced = createDebouncedRequest(300, run);

      debounced.schedule(productListRequest("Ana", 0, "todos"));
      debounced.schedule(productListRequest("María", 0, "todos"));
      vi.advanceTimersByTime(300);

      expect(run).toHaveBeenCalledTimes(1);
      expect(run).toHaveBeenCalledWith({ q: "María", offset: 0, webVisible: undefined });
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels a pending request without running it", () => {
    vi.useFakeTimers();
    try {
      const run = vi.fn();
      const debounced = createDebouncedRequest(300, run);

      debounced.schedule({ offset: 0 });
      debounced.cancel();
      vi.advanceTimersByTime(300);

      expect(run).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("product search controller", () => {
  it("trims, bounds, begins immediately and reloads after the debounce", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue(undefined);
      const controller = createProductSearchController({ begin, reload, delay: 300 });

      const active = controller.type(`  ${"a".repeat(120)}  `);

      expect(active.length).toBeLessThanOrEqual(100);
      expect(begin).toHaveBeenCalledWith({
        q: "a".repeat(98),
        offset: 0,
        webVisible: undefined,
      });
      expect(reload).not.toHaveBeenCalled();

      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenCalledWith({ q: "a".repeat(98), offset: 0, webVisible: undefined });
    } finally {
      vi.useRealTimers();
    }
  });

  it("normalizes whitespace-only input to an unfiltered request", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue(undefined);
      const controller = createProductSearchController({ begin, reload, delay: 300 });

      expect(controller.type("   ")).toBe("");
      expect(begin).toHaveBeenCalledWith({ offset: 0, webVisible: undefined });
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenCalledWith({ offset: 0, webVisible: undefined });
    } finally {
      vi.useRealTimers();
    }
  });

  it("clear begins and schedules an unfiltered request at the first page", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue(undefined);
      const controller = createProductSearchController({ begin, reload, delay: 300 });

      controller.type("Ana");
      controller.clear();

      expect(begin).toHaveBeenLastCalledWith({ offset: 0, webVisible: undefined });
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenLastCalledWith({ offset: 0, webVisible: undefined });
    } finally {
      vi.useRealTimers();
    }
  });

  it("debounces rapid typing to the latest query", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue(undefined);
      const controller = createProductSearchController({ begin, reload, delay: 300 });

      controller.type("Ana");
      controller.type("María");

      expect(begin).toHaveBeenCalledTimes(2);
      expect(begin).toHaveBeenLastCalledWith({ q: "María", offset: 0, webVisible: undefined });

      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledWith({ q: "María", offset: 0, webVisible: undefined });
    } finally {
      vi.useRealTimers();
    }
  });

  it("retry reloads immediately with the active term, page and visibility", async () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue(undefined);
      const controller = createProductSearchController({ begin, reload, delay: 300 });

      controller.type("Ana");
      vi.advanceTimersByTime(300);
      await controller.goToOffset(24);
      await controller.setVisibility("web");
      expect(reload).toHaveBeenLastCalledWith({ q: "Ana", offset: 0, webVisible: true });

      await controller.retry();
      expect(reload).toHaveBeenLastCalledWith({ q: "Ana", offset: 0, webVisible: true });
    } finally {
      vi.useRealTimers();
    }
  });

  it("goToOffset runs immediately and cancels a pending debounced search", async () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue(undefined);
      const controller = createProductSearchController({ begin, reload, delay: 300 });

      controller.type("Ana");
      const pagination = controller.goToOffset(12);
      vi.advanceTimersByTime(300);
      await pagination;

      expect(reload).toHaveBeenCalledTimes(1);
      expect(reload).toHaveBeenCalledWith({ q: "Ana", offset: 12, webVisible: undefined });
    } finally {
      vi.useRealTimers();
    }
  });

  it("typing after paginating resets to the first page", () => {
    vi.useFakeTimers();
    try {
      const begin = vi.fn();
      const reload = vi.fn().mockResolvedValue(undefined);
      const controller = createProductSearchController({ begin, reload, delay: 300 });

      void controller.goToOffset(24);
      controller.type("Ana");

      expect(begin).toHaveBeenLastCalledWith({ q: "Ana", offset: 0, webVisible: undefined });
      vi.advanceTimersByTime(300);
      expect(reload).toHaveBeenLastCalledWith({ q: "Ana", offset: 0, webVisible: undefined });
    } finally {
      vi.useRealTimers();
    }
  });

  it("maps visibility filters to webVisible params and resets the page", async () => {
    const begin = vi.fn();
    const reload = vi.fn().mockResolvedValue(undefined);
    const controller = createProductSearchController({ begin, reload, delay: 300 });

    await controller.goToOffset(36);
    await controller.setVisibility("web");
    expect(reload).toHaveBeenLastCalledWith({ offset: 0, webVisible: true });

    await controller.setVisibility("interno");
    expect(reload).toHaveBeenLastCalledWith({ offset: 0, webVisible: false });

    await controller.setVisibility("encargo");
    expect(reload).toHaveBeenLastCalledWith({
      offset: 0,
      webVisible: undefined,
      madeToOrder: true,
    });

    await controller.setVisibility("todos");
    expect(reload).toHaveBeenLastCalledWith({ offset: 0, webVisible: undefined });
  });
});
