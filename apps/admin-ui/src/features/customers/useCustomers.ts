import { useCallback, useEffect, useRef, useState } from "react";

import type { CustomerSummary } from "@publiex/api-contract";

import { listCustomers, type CustomerListRequest } from "./customers-api";

export type CustomersLoadState =
  | { status: "loading"; customers: CustomerSummary[] }
  | { status: "ready"; customers: CustomerSummary[] }
  | { status: "error"; customers: CustomerSummary[] };

export type CustomerSearchQuery = CustomerListRequest;

export interface CustomerReloadCoordinator {
  reload: (query?: CustomerSearchQuery) => Promise<void>;
  begin: (query?: CustomerSearchQuery) => void;
  activate: () => void;
  invalidate: () => void;
}

export interface DebouncedQueryScheduler {
  schedule: (query?: CustomerSearchQuery) => void;
  cancel: () => void;
}

export function createCustomerReloadCoordinator(
  loader: (query?: CustomerSearchQuery) => Promise<CustomerSummary[]>,
  publish: (state: CustomersLoadState) => void,
): CustomerReloadCoordinator {
  let active = true;
  let latestIntent = 0;
  let currentQuery: CustomerSearchQuery | undefined;

  return {
    activate() {
      active = true;
    },
    begin(query?: CustomerSearchQuery) {
      latestIntent += 1;
      currentQuery = query;
      if (active) {
        publish({ status: "loading", customers: [] });
      }
    },
    async reload(query?: CustomerSearchQuery) {
      const intent = ++latestIntent;
      currentQuery = query;
      try {
        const customers = await (query ? loader(query) : loader());
        if (active && intent === latestIntent && query === currentQuery) {
          publish({ status: "ready", customers });
        }
      } catch {
        if (active && intent === latestIntent && query === currentQuery) {
          publish({ status: "error", customers: [] });
        }
      }
    },
    invalidate() {
      active = false;
      latestIntent += 1;
      currentQuery = undefined;
    },
  };
}

export function createDebouncedQuery(
  delay: number,
  run: (query?: CustomerSearchQuery) => void,
): DebouncedQueryScheduler {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const cancel = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  return {
    schedule(query?: CustomerSearchQuery) {
      cancel();
      timer = setTimeout(() => {
        timer = undefined;
        run(query);
      }, delay);
    },
    cancel,
  };
}

export interface CustomerSearchController {
  type: (value: string) => string;
  clear: () => void;
  retry: () => Promise<void>;
  refresh: () => Promise<void>;
  cancel: () => void;
  dispose: () => void;
}

export function customerReloadQuery(value: string): CustomerSearchQuery | undefined {
  const trimmed = value.trim();
  return trimmed ? { q: trimmed } : undefined;
}

export function createCustomerSearchController(options: {
  begin: (query?: CustomerSearchQuery) => void;
  reload: (query?: CustomerSearchQuery) => Promise<void>;
  buildQuery?: (term: string) => CustomerSearchQuery | undefined;
  delay?: number;
}): CustomerSearchController {
  const delay = options.delay ?? 300;
  const buildQuery = options.buildQuery ?? customerReloadQuery;
  const scheduler = createDebouncedQuery(delay, (query?: CustomerSearchQuery) => {
    void options.reload(query);
  });
  let activeQuery = "";

  const dispatch = (term: string) => {
    const query = buildQuery(term);
    options.begin(query);
    scheduler.schedule(query);
  };

  return {
    type(value: string) {
      const bounded = value.slice(0, 100);
      activeQuery = bounded.trim();
      const query = buildQuery(activeQuery);
      options.begin(query);
      scheduler.schedule(query);
      return activeQuery;
    },
    clear() {
      activeQuery = "";
      dispatch("");
    },
    retry() {
      const query = buildQuery(activeQuery);
      options.begin(query);
      return options.reload(query);
    },
    refresh() {
      scheduler.cancel();
      const query = buildQuery(activeQuery);
      options.begin(query);
      return options.reload(query);
    },
    cancel() {
      scheduler.cancel();
    },
    dispose() {
      scheduler.cancel();
    },
  };
}

export function useCustomers() {
  const [state, setState] = useState<CustomersLoadState>({ status: "loading", customers: [] });
  const coordinator = useRef<CustomerReloadCoordinator | null>(null);
  if (!coordinator.current) {
    coordinator.current = createCustomerReloadCoordinator(listCustomers, setState);
  }
  const reload = useCallback(
    (query?: CustomerSearchQuery) => coordinator.current!.reload(query),
    [],
  );
  const begin = useCallback((query?: CustomerSearchQuery) => coordinator.current!.begin(query), []);

  useEffect(() => {
    coordinator.current?.activate();
    void reload();
    return () => {
      coordinator.current?.invalidate();
    };
  }, [reload]);

  return { ...state, reload, begin };
}

export function customerDisplayName(
  customer: Pick<CustomerSummary, "type" | "name" | "legal_name" | "trade_name">,
): string {
  if (customer.type === "empresa") {
    return customer.legal_name ?? customer.trade_name ?? customer.name ?? "Empresa";
  }

  return customer.name ?? "Persona";
}
