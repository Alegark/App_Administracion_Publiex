/** HTTP controls shared by the Worker API boundary. */

export const API_SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
} as const;

const MUTATION_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function normalizeOrigin(value: string): string | undefined {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      return undefined;
    }
    return url.origin;
  } catch {
    return undefined;
  }
}

/**
 * Allows non-browser/server-to-server calls without Origin, but rejects a
 * supplied origin that is not the configured same-origin application URL.
 * Invalid configuration fails closed whenever a browser sends Origin.
 */
export function isMutationOriginAllowed(request: Request, configuredOrigin?: string): boolean {
  if (!MUTATION_METHODS.has(request.method.toUpperCase())) return true;

  const suppliedOrigin = request.headers.get("origin");
  if (suppliedOrigin === null) return true;

  const requestOrigin = normalizeOrigin(suppliedOrigin);
  if (!requestOrigin) return false;

  const expectedOrigin = configuredOrigin
    ? normalizeOrigin(configuredOrigin.trim())
    : normalizeOrigin(new URL(request.url).origin);
  return expectedOrigin !== undefined && requestOrigin === expectedOrigin;
}
