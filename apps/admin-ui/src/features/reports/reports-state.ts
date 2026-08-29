import { useCallback, useEffect, useRef, useState } from "react";

import type { ReportQuery, ReportResponse } from "@publiex/api-contract";

import { getReport } from "./reports-api";

export type ReportLoadState =
  | { readonly status: "loading"; readonly data: null }
  | { readonly status: "ready"; readonly data: ReportResponse }
  | { readonly status: "error"; readonly data: null };

export type ReportState = ReportLoadState & { readonly retry: () => void };

export function useReport(query: ReportQuery): ReportState {
  const [state, setState] = useState<ReportLoadState>({ status: "loading", data: null });
  const requestRef = useRef(0);
  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setState({ status: "loading", data: null });
    try {
      const report = await getReport(query);
      if (requestId === requestRef.current) setState({ status: "ready", data: report });
    } catch {
      if (requestId === requestRef.current) setState({ status: "error", data: null });
    }
  }, [query]);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  return { ...state, retry: () => void load() };
}
