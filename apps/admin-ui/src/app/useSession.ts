import { useEffect, useState } from "react";

import { SESSION_ENDPOINT, isSessionResponse } from "@publiex/api-contract";
import type { SessionResponse } from "@publiex/api-contract";

export type SessionStatus = "checking" | "authorized" | "unauthorized";

export interface SessionState {
  readonly status: SessionStatus;
  readonly user: SessionResponse["user"] | null;
}

const SESSION_TIMEOUT_MS = 5_000;

export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ status: "checking", user: null });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);

    async function loadSession() {
      try {
        const response = await fetch(SESSION_ENDPOINT, {
          headers: { accept: "application/json" },
          signal: controller.signal,
        });
        const body: unknown = await response.json();

        if (!response.ok || !isSessionResponse(body)) {
          if (active) setState({ status: "unauthorized", user: null });
          return;
        }

        if (active) setState({ status: "authorized", user: body.user });
      } catch {
        if (active) setState({ status: "unauthorized", user: null });
      } finally {
        window.clearTimeout(timeout);
      }
    }

    void loadSession();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return state;
}
