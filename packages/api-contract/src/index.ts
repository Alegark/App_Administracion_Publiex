export const API_V1_PREFIX = "/api/v1" as const;
export const HEALTH_ENDPOINT = `${API_V1_PREFIX}/health` as const;
export const SESSION_ENDPOINT = `${API_V1_PREFIX}/session` as const;
export const CONTROL_ENDPOINT = `${API_V1_PREFIX}/control` as const;
export const CONTROL_SETTINGS_ENDPOINT = `${API_V1_PREFIX}/control/settings` as const;
export const CUSTOMERS_ENDPOINT = `${API_V1_PREFIX}/customers` as const;

export function customerEndpoint(id: string): string {
  return `${CUSTOMERS_ENDPOINT}/${encodeURIComponent(id)}`;
}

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

export interface ControlSettingsWriteRequest {
  readonly key: string;
  readonly value: string;
}

export interface ControlSettingsResponse {
  readonly key: string;
  readonly value: string;
  readonly revision: number;
  readonly request_id: string;
}

export type CustomerType = "persona" | "empresa";
export type CustomerDocumentType = "cedula" | "rif";

export interface Customer {
  readonly id: string;
  readonly type: CustomerType;
  readonly name: string | null;
  readonly legal_name: string | null;
  readonly trade_name: string | null;
  readonly document_type: CustomerDocumentType | null;
  readonly document_number: string | null;
  readonly phone: string | null;
  readonly whatsapp_phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly city: string | null;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateCustomerRequest {
  readonly type: CustomerType;
  readonly name?: string;
  readonly legal_name?: string;
  readonly trade_name?: string;
  readonly document_type?: CustomerDocumentType;
  readonly document_number?: string;
  readonly phone?: string;
  readonly whatsapp_phone?: string;
  readonly email?: string;
  readonly address?: string;
  readonly city?: string;
}

export interface CustomerListResponse {
  readonly customers: readonly Customer[];
  readonly request_id: string;
}

export interface CustomerResponse {
  readonly customer: Customer;
  readonly request_id: string;
}

export type ApiErrorCode =
  | "NOT_FOUND"
  | "METHOD_NOT_ALLOWED"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "REVISION_CONFLICT"
  | "SERVICE_UNAVAILABLE"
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

export function isControlSettingsWriteRequest(
  value: unknown,
): value is ControlSettingsWriteRequest {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return typeof candidate.key === "string" && typeof candidate.value === "string";
}

export function isCustomerType(value: unknown): value is CustomerType {
  return value === "persona" || value === "empresa";
}

export function isCreateCustomerRequest(value: unknown): value is CreateCustomerRequest {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  if (!isCustomerType(candidate.type)) return false;

  if (candidate.type === "persona") {
    return typeof candidate.name === "string" && candidate.name.trim().length > 0;
  }

  return typeof candidate.legal_name === "string" && candidate.legal_name.trim().length > 0;
}

export function isCustomer(value: unknown): value is Customer {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    isCustomerType(candidate.type) &&
    typeof candidate.revision === "number" &&
    typeof candidate.created_at === "string" &&
    typeof candidate.updated_at === "string"
  );
}

export function isCustomerListResponse(value: unknown): value is CustomerListResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.request_id === "string" &&
    Array.isArray(candidate.customers) &&
    candidate.customers.every(isCustomer)
  );
}

export function isCustomerResponse(value: unknown): value is CustomerResponse {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return typeof candidate.request_id === "string" && isCustomer(candidate.customer);
}
