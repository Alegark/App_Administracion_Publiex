export const API_V1_PREFIX = "/api/v1" as const;
export const HEALTH_ENDPOINT = `${API_V1_PREFIX}/health` as const;
export const SESSION_ENDPOINT = `${API_V1_PREFIX}/session` as const;
export const CONTROL_ENDPOINT = `${API_V1_PREFIX}/control` as const;

export type HealthStatus = "ok" | "degraded";

export interface HealthResponse {
  readonly service: "publiex-admin";
  readonly status: HealthStatus;
  readonly version: string;
  readonly request_id: string;
}

export type SessionRole = "owner_admin";

export interface SessionResponse {
  readonly user: {
    readonly id: string;
    readonly display_name: string;
    readonly roles: readonly SessionRole[];
  };
  readonly request_id: string;
}

export interface ControlResponse {
  readonly authorized: true;
  readonly request_id: string;
}

export type ApiErrorCode =
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "REVISION_CONFLICT"
  | "INTERNAL";

export interface ApiErrorBody {
  readonly error: {
    readonly code: ApiErrorCode;
    readonly message: string;
    readonly request_id: string;
  };
}

export function isHealthResponse(value: unknown): value is HealthResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    candidate.service === "publiex-admin" &&
    (candidate.status === "ok" || candidate.status === "degraded") &&
    typeof candidate.version === "string" &&
    typeof candidate.request_id === "string"
  );
}

export function isSessionResponse(value: unknown): value is SessionResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  const user = candidate.user as Record<string, unknown> | undefined;
  if (!user || typeof user !== "object") return false;

  return (
    typeof candidate.request_id === "string" &&
    typeof user.id === "string" &&
    typeof user.display_name === "string" &&
    Array.isArray(user.roles) &&
    user.roles.every((role) => role === "owner_admin")
  );
}
