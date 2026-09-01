/**
 * Mutations in the online app must never be queued locally or reported as
 * saved while the browser is offline.  This guard is intentionally small and
 * UI-only: the Worker remains the authority for validation and idempotency.
 */
export const OFFLINE_MUTATION_MESSAGE =
  "Sin conexión. No se guardó ningún cambio. Conecta internet y vuelve a intentarlo.";

export class OfflineMutationError extends Error {
  readonly status = 0;
  readonly code = "OFFLINE" as const;
  readonly retryable = true as const;

  constructor() {
    super(OFFLINE_MUTATION_MESSAGE);
    this.name = "OfflineMutationError";
  }
}

export function isOfflineMutationError(error: unknown): error is OfflineMutationError {
  return error instanceof OfflineMutationError;
}

export function mutationErrorMessage(error: unknown, fallback: string): string {
  return isOfflineMutationError(error) ? error.message : fallback;
}

export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Reject before creating a network request when the browser already knows it is offline. */
export function assertMutationAvailable(): void {
  if (isBrowserOffline()) throw new OfflineMutationError();
}

/**
 * Execute a write request without introducing an offline queue.  If the
 * network disappears while fetch is in flight, expose the same actionable
 * error only when the browser confirms the offline state; other failures keep
 * their original error for the feature-specific handling.
 */
export async function fetchMutation(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  assertMutationAvailable();
  try {
    return await fetch(input, init);
  } catch (error) {
    if (isBrowserOffline()) throw new OfflineMutationError();
    throw error;
  }
}
