import { useEffect, useState } from "react";

import { HEALTH_ENDPOINT, isHealthResponse } from "@publiex/api-contract";
import type { ServiceStatus } from "@publiex/ui";

const HEALTH_TIMEOUT_MS = 5_000;

export function useServiceHealth(): ServiceStatus {
  const [status, setStatus] = useState<ServiceStatus>("checking");

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);

    async function checkHealth() {
      try {
        const response = await fetch(HEALTH_ENDPOINT, {
          headers: { accept: "application/json" },
          signal: controller.signal,
        });
        const body: unknown = await response.json();

        if (!response.ok || !isHealthResponse(body)) {
          setStatus("degraded");
          return;
        }

        setStatus(body.status === "ok" ? "available" : "degraded");
      } catch {
        if (active) setStatus("offline");
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void checkHealth();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return status;
}
