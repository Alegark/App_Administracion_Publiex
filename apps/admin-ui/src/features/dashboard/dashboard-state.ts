import { useCallback, useEffect, useRef, useState } from "react";

import type { DashboardResponse } from "@publiex/api-contract";

import { getDashboard } from "./dashboard-api";

export type DashboardLoadState =
  | { readonly status: "loading"; readonly data: null }
  | { readonly status: "ready"; readonly data: DashboardResponse }
  | { readonly status: "error"; readonly data: null };

export type DashboardState = DashboardLoadState & {
  readonly retry: () => void;
};

export function useDashboard(month?: string): DashboardState {
  const [state, setState] = useState<DashboardLoadState>({ status: "loading", data: null });
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setState({ status: "loading", data: null });
    try {
      const dashboard = await getDashboard(month);
      if (requestId === requestRef.current) setState({ status: "ready", data: dashboard });
    } catch {
      if (requestId === requestRef.current) setState({ status: "error", data: null });
    }
  }, [month]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  return { ...state, retry: () => void load() };
}
