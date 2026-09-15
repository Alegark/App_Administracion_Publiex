/**
 * Contrato común para errores HTTP del Worker.
 *
 * Las incidencias de validación son deliberadamente pequeñas y acotadas: solo
 * exponen el campo, la regla y un mensaje accionable. Nunca deben incluir
 * consultas SQL, cabeceras, tokens ni datos personales.
 */

export const API_ERROR_LIMITS = {
  message: 240,
  request_id: 200,
  field: 80,
  rule: 40,
  issue_message: 240,
  max_issues: 20,
} as const;

export const API_ERROR_CODES = [
  "NOT_FOUND",
  "METHOD_NOT_ALLOWED",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "VALIDATION_ERROR",
  "PRECONDITION_REQUIRED",
  "IDEMPOTENCY_CONFLICT",
  "REVISION_CONFLICT",
  "INVALID_TRANSITION",
  "DOCUMENT_NUMBER_CONFLICT",
  "PAYMENT_EXCEEDS_BALANCE",
  "DOCUMENT_PERSISTENCE_DISABLED",
  "SYNC_ALREADY_RUNNING",
  "SERVICE_UNAVAILABLE",
  "INTERNAL",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const API_VALIDATION_RULES = [
  "required",
  "format",
  "range",
  "length",
  "unsupported",
  "conflict",
] as const;

export type ApiValidationRule = (typeof API_VALIDATION_RULES)[number];

export interface ApiValidationIssue {
  readonly field: string;
  readonly rule: ApiValidationRule;
  readonly message: string;
}

export interface ApiError {
  readonly code: ApiErrorCode;
  readonly message: string;
  readonly request_id: string;
  readonly issues?: readonly ApiValidationIssue[];
}

export interface ApiErrorBody {
  readonly error: ApiError;
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return typeof value === "string" && (API_ERROR_CODES as readonly string[]).includes(value);
}

export function isApiValidationIssue(value: unknown): value is ApiValidationIssue {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  return (
    hasOnlyKeys(candidate, ["field", "rule", "message"]) &&
    boundedString(candidate.field, API_ERROR_LIMITS.field) &&
    isApiValidationRule(candidate.rule) &&
    boundedString(candidate.message, API_ERROR_LIMITS.issue_message)
  );
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Record<string, unknown>;
  if (
    !hasOnlyKeys(candidate, ["error"]) ||
    !candidate.error ||
    typeof candidate.error !== "object"
  ) {
    return false;
  }

  const error = candidate.error as Record<string, unknown>;
  if (
    !hasOnlyKeys(error, ["code", "message", "request_id", "issues"]) ||
    !isApiErrorCode(error.code) ||
    !boundedString(error.message, API_ERROR_LIMITS.message) ||
    !boundedString(error.request_id, API_ERROR_LIMITS.request_id)
  ) {
    return false;
  }

  if (error.issues === undefined) return true;
  if (error.code !== "VALIDATION_ERROR" || !Array.isArray(error.issues)) return false;

  return (
    error.issues.length > 0 &&
    error.issues.length <= API_ERROR_LIMITS.max_issues &&
    error.issues.every(isApiValidationIssue)
  );
}

function isApiValidationRule(value: unknown): value is ApiValidationRule {
  return typeof value === "string" && (API_VALIDATION_RULES as readonly string[]).includes(value);
}

function boundedString(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

function hasOnlyKeys(candidate: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(candidate).every((key) => allowed.includes(key));
}
