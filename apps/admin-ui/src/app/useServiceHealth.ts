import { useEffect, useState } from "react";

import { HEALTH_ENDPOINT, isHealthResponse } from "@publiex/api-contract";
import type { ServiceStatus } from "@publiex/ui";

const HEALTH_TIMEOUT_MS = 5_000;

function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function useServiceHealth(): ServiceStatus {
  const [status, setStatus] = useState<ServiceStatus>(() =>
    isBrowserOffline() ? "offline" : "checking",
  );

  useEffect(() => {
    let active = true;
    let controller: AbortController | null = null;
    let timeout: number | null = null;
    let requestSequence = 0;

    const invalidateHealthRequest = () => {
      requestSequence += 1;
      controller?.abort();
      if (timeout !== null) window.clearTimeout(timeout);
      timeout = null;
      controller = null;
    };

    async function checkHealth() {
      invalidateHealthRequest();
      const requestId = requestSequence;

      if (isBrowserOffline()) {
        if (active) setStatus("offline");
        return;
      }

      const requestController = new AbortController();
      const requestTimeout = window.setTimeout(() => requestController.abort(), HEALTH_TIMEOUT_MS);
      controller = requestController;
      timeout = requestTimeout;

      try {
        const response = await fetch(HEALTH_ENDPOINT, {
          headers: { accept: "application/json" },
          signal: requestController.signal,
        });
        const body: unknown = await response.json();

        if (!active || requestId !== requestSequence) return;
        if (isBrowserOffline()) {
          setStatus("offline");
          return;
        }
        if (!response.ok || !isHealthResponse(body)) {
          setStatus("degraded");
          return;
        }

        setStatus(body.status === "ok" ? "available" : "degraded");
      } catch {
        if (active && requestId === requestSequence) setStatus("offline");
      } finally {
        window.clearTimeout(requestTimeout);
        if (timeout === requestTimeout) timeout = null;
        if (controller === requestController) controller = null;
      }
    }

    const handleOffline = () => {
      invalidateHealthRequest();
      if (active) setStatus("offline");
    };

    const handleOnline = () => {
      if (!active) return;
      setStatus("checking");
      void checkHealth();
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    void checkHealth();

    return () => {
      active = false;
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      invalidateHealthRequest();
    };
  }, []);

  return status;
}
