import { useCallback, useEffect, useRef, useState } from "react";

import type { ProductSummary } from "@publiex/api-contract";

import { listProducts } from "./products-api";
import type { ProductListResult } from "./products-api";

export const PRODUCTS_PAGE_SIZE = 12;
export const PRODUCT_SEARCH_MAX_LENGTH = 100;

export type ProductListFilter = "todos" | "web" | "interno" | "encargo";

export type ProductsLoadState =
  | { status: "loading"; products: ProductSummary[]; total: number }
  | { status: "ready"; products: ProductSummary[]; total: number }
  | { status: "error"; products: ProductSummary[]; total: number };

function productMatchesFilter(product: ProductSummary, filter: ProductListFilter): boolean {
  if (filter === "todos") return true;
  if (filter === "web") return product.is_web_visible;
  if (filter === "interno") return !product.is_web_visible;
  return product.web_available_quantity === null || product.web_available_quantity <= 0;
}

export function replaceProductInState(
  state: ProductsLoadState,
  updated: ProductSummary,
  filter: ProductListFilter,
): ProductsLoadState {
  if (state.status === "error") return state;
  if (!state.products.some((product) => product.id === updated.id)) return state;

  if (productMatchesFilter(updated, filter)) {
    return {
      ...state,
      products: state.products.map((product) => (product.id === updated.id ? updated : product)),
    };
  }

  return {
    ...state,
    products: state.products.filter((product) => product.id !== updated.id),
    total: Math.max(0, state.total - 1),
  };
}

export interface ProductsRequest {
  readonly q?: string;
  readonly offset: number;
  readonly webVisible?: boolean;
  readonly madeToOrder?: boolean;
}

export interface ProductsReloadCoordinator {
  reload: (request: ProductsRequest) => Promise<void>;
  begin: (request: ProductsRequest) => void;
  activate: () => void;
  invalidate: () => void;
}

export function createProductsReloadCoordinator(
  loader: (request: ProductsRequest) => Promise<ProductListResult>,
  publish: (state: ProductsLoadState) => void,
): ProductsReloadCoordinator {
  let active = true;
  let latestIntent = 0;
  let currentRequest: ProductsRequest | undefined;
  let lastTotal = 0;

  return {
    activate() {
      active = true;
    },
    begin(request: ProductsRequest) {
      latestIntent += 1;
      currentRequest = request;
      if (active) {
        publish({ status: "loading", products: [], total: lastTotal });
      }
    },
    async reload(request: ProductsRequest) {
      const intent = ++latestIntent;
      currentRequest = request;
      try {
        const result = await loader(request);
        if (active && intent === latestIntent && request === currentRequest) {
          lastTotal = result.total;
          publish({ status: "ready", products: result.products, total: result.total });
        }
      } catch {
        if (active && intent === latestIntent && request === currentRequest) {
          publish({ status: "error", products: [], total: lastTotal });
        }
      }
    },
    invalidate() {
      active = false;
      latestIntent += 1;
      currentRequest = undefined;
    },
  };
}

export interface DebouncedRequestScheduler {
  schedule: (request: ProductsRequest) => void;
  cancel: () => void;
}

export function createDebouncedRequest(
  delay: number,
  run: (request: ProductsRequest) => void,
): DebouncedRequestScheduler {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  return {
    schedule(request: ProductsRequest) {
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        run(request);
      }, delay);
    },
    cancel,
  };
}

export function productListRequest(
  term: string,
  offset: number,
  filter: ProductListFilter,
): ProductsRequest {
  const trimmed = term.trim();
  return {
    q: trimmed || undefined,
    offset,
    webVisible: filter === "todos" || filter === "encargo" ? undefined : filter === "web",
    madeToOrder: filter === "encargo" ? true : undefined,
  };
}

export interface ProductSearchController {
  type: (value: string) => string;
  clear: () => string;
  retry: () => Promise<void>;
  goToOffset: (offset: number) => Promise<void>;
  setVisibility: (filter: ProductListFilter) => Promise<void>;
  activeVisibility: () => ProductListFilter;
  cancelPending: () => void;
  dispose: () => void;
}

export function createProductSearchController(options: {
  begin: (request: ProductsRequest) => void;
  reload: (request: ProductsRequest) => Promise<void>;
  delay?: number;
}): ProductSearchController {
  const delay = options.delay ?? 300;
  const scheduler = createDebouncedRequest(delay, (request) => {
    void options.reload(request);
  });
  let activeTerm = "";
  let activeOffset = 0;
  let activeVisibility: ProductListFilter = "todos";

  const dispatchImmediate = (term: string, offset: number, visibility: ProductListFilter) => {
    const request = productListRequest(term, offset, visibility);
    options.begin(request);
    return options.reload(request);
  };

  return {
    type(value: string) {
      const bounded = value.slice(0, PRODUCT_SEARCH_MAX_LENGTH);
      activeTerm = bounded.trim();
      activeOffset = 0;
      const request = productListRequest(activeTerm, 0, activeVisibility);
      options.begin(request);
      scheduler.schedule(request);
      return activeTerm;
    },
    clear() {
      activeTerm = "";
      activeOffset = 0;
      const request = productListRequest("", 0, activeVisibility);
      options.begin(request);
      scheduler.schedule(request);
      return "";
    },
    retry() {
      return dispatchImmediate(activeTerm, activeOffset, activeVisibility);
    },
    goToOffset(offset: number) {
      scheduler.cancel();
      activeOffset = Math.max(0, offset);
      return dispatchImmediate(activeTerm, activeOffset, activeVisibility);
    },
    async setVisibility(visibility: ProductListFilter) {
      scheduler.cancel();
      activeVisibility = visibility;
      activeOffset = 0;
      await dispatchImmediate(activeTerm, 0, visibility);
    },
    activeVisibility() {
      return activeVisibility;
    },
    cancelPending() {
      scheduler.cancel();
    },
    dispose() {
      scheduler.cancel();
    },
  };
}

export function useProducts() {
  const [state, setState] = useState<ProductsLoadState>({
    status: "loading",
    products: [],
    total: 0,
  });
  const [query, setQuery] = useState("");
  const [visibility, setVisibilityState] = useState<ProductListFilter>("todos");
  const [offset, setOffset] = useState(0);

  const coordinator = useRef<ProductsReloadCoordinator | null>(null);
  if (!coordinator.current) {
    coordinator.current = createProductsReloadCoordinator((request) => {
      setOffset(request.offset);
      return listProducts({
        q: request.q,
        is_web_visible: request.webVisible,
        web_availability: request.madeToOrder ? "made_to_order" : undefined,
        limit: PRODUCTS_PAGE_SIZE,
        offset: request.offset,
      });
    }, setState);
  }

  const searchController = useRef<ProductSearchController | null>(null);
  if (!searchController.current) {
    searchController.current = createProductSearchController({
      begin: (request) => coordinator.current!.begin(request),
      reload: (request) => coordinator.current!.reload(request),
    });
  }

  const reload = useCallback(
    (request: ProductsRequest) => coordinator.current!.reload(request),
    [],
  );

  useEffect(() => {
    coordinator.current?.activate();
    void reload(productListRequest("", 0, "todos"));
    return () => {
      searchController.current?.dispose();
      coordinator.current?.invalidate();
    };
  }, [reload]);

  const handleSearchChange = useCallback((value: string) => {
    setQuery(searchController.current!.type(value));
  }, []);

  const clearSearch = useCallback(() => {
    setQuery(searchController.current!.clear());
  }, []);

  const goToOffset = useCallback((nextOffset: number) => {
    return searchController.current!.goToOffset(nextOffset);
  }, []);

  const changeVisibility = useCallback((next: ProductListFilter) => {
    setVisibilityState(next);
    return searchController.current!.setVisibility(next);
  }, []);

  const retry = useCallback(() => searchController.current!.retry(), []);

  const replaceProduct = useCallback((updated: ProductSummary) => {
    const activeFilter = searchController.current!.activeVisibility();
    setState((current) => replaceProductInState(current, updated, activeFilter));
  }, []);

  return {
    status: state.status,
    products: state.products,
    total: state.total,
    limit: PRODUCTS_PAGE_SIZE,
    offset,
    query,
    visibility,
    search: handleSearchChange,
    clearSearch,
    goToOffset,
    changeVisibility,
    retry,
    replaceProduct,
  };
}
