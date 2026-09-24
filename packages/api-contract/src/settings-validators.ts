export const COMPANY_PROFILE_ENDPOINT = "/api/v1/control/company" as const;
export const DOCUMENT_SETTINGS_ENDPOINT = "/api/v1/control/documents" as const;

export const COMPANY_PROFILE_LIMITS = {
  legal_name: 300,
  trade_name: 300,
  tax_id: 100,
  phone: 50,
  email: 320,
  address: 500,
  city: 120,
  bank_details: 1000,
  payment_details: 1000,
  logo_object_key: 512,
} as const;

export const DOCUMENT_SETTINGS_LIMITS = {
  default_payment_method: 200,
  default_delivery_note: 1000,
  default_terms: 2000,
  sequence_prefix: 32,
} as const;

export type CompanyProfile = {
  readonly legal_name: string;
  readonly trade_name: string;
  readonly tax_id: string;
  readonly phone: string;
  readonly email: string;
  readonly address: string;
  readonly city: string;
  readonly bank_details: string;
  readonly payment_details: string;
  readonly logo_object_key: string | null;
  readonly revision: number;
  readonly updated_at: string;
};

export type CompanyProfileResponse = CompanyProfile & {
  readonly request_id: string;
};

export type UpdateCompanyProfileRequest = Omit<CompanyProfile, "updated_at">;

export type DocumentType = "quote" | "order" | "receipt";

export type DocumentSequence = {
  readonly document_type: DocumentType;
  readonly prefix: string;
  readonly next_value: number;
  readonly padding: number;
  readonly revision: number;
  readonly updated_at: string;
  /** True once at least one number has been issued or historically reserved. */
  readonly has_issued_documents?: boolean;
};

export type DocumentSequenceInput = Omit<DocumentSequence, "updated_at" | "has_issued_documents">;

export type DocumentSettings = {
  readonly tax_enabled: boolean;
  readonly tax_rate_basis_points: number;
  readonly default_payment_method: string;
  readonly default_delivery_note: string;
  readonly default_terms: string;
  readonly revision: number;
  readonly sequences: readonly DocumentSequence[];
};

export type DocumentSettingsResponse = DocumentSettings & {
  readonly request_id: string;
};

export type UpdateDocumentSettingsRequest = Omit<DocumentSettings, "sequences"> & {
  readonly sequences: readonly DocumentSequenceInput[];
};

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const expected = new Set(keys);
  return (
    Object.keys(value).every((key) => expected.has(key)) &&
    expected.size === Object.keys(value).length
  );
}

function withoutKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const copy = { ...value };
  for (const key of keys) delete copy[key];
  return copy;
}

function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength;
}

function isNullableString(value: unknown, maxLength: number): value is string | null {
  return value === null || isString(value, maxLength);
}

const companyKeys = [
  "legal_name",
  "trade_name",
  "tax_id",
  "phone",
  "email",
  "address",
  "city",
  "bank_details",
  "payment_details",
  "logo_object_key",
  "revision",
  "updated_at",
] as const;

const companyResponseKeys = [...companyKeys, "request_id"] as const;

function isCompanyShape(value: unknown, withUpdatedAt: boolean): value is CompanyProfile {
  const candidate = record(value);
  if (!candidate) return false;

  const keys = withUpdatedAt ? companyKeys : companyKeys.filter((key) => key !== "updated_at");
  if (!hasOnlyKeys(candidate, keys)) return false;

  return (
    isString(candidate.legal_name, COMPANY_PROFILE_LIMITS.legal_name) &&
    isString(candidate.trade_name, COMPANY_PROFILE_LIMITS.trade_name) &&
    isString(candidate.tax_id, COMPANY_PROFILE_LIMITS.tax_id) &&
    isString(candidate.phone, COMPANY_PROFILE_LIMITS.phone) &&
    isString(candidate.email, COMPANY_PROFILE_LIMITS.email) &&
    isString(candidate.address, COMPANY_PROFILE_LIMITS.address) &&
    isString(candidate.city, COMPANY_PROFILE_LIMITS.city) &&
    isString(candidate.bank_details, COMPANY_PROFILE_LIMITS.bank_details) &&
    isString(candidate.payment_details, COMPANY_PROFILE_LIMITS.payment_details) &&
    isNullableString(candidate.logo_object_key, COMPANY_PROFILE_LIMITS.logo_object_key) &&
    isRevision(candidate.revision) &&
    (!withUpdatedAt || isString(candidate.updated_at, 64))
  );
}

export function isCompanyProfileResponse(value: unknown): value is CompanyProfileResponse {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, companyResponseKeys)) return false;
  return (
    isCompanyShape(withoutKeys(candidate, ["request_id"]), true) &&
    isString(candidate.request_id, 200)
  );
}

export function isUpdateCompanyProfileRequest(
  value: unknown,
): value is UpdateCompanyProfileRequest {
  return isCompanyShape(value, false);
}

function hasControlCharacters(value: string): boolean {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1f || codePoint === 0x7f;
  });
}

export function validateCompanyProfileRequest(value: unknown): string | undefined {
  if (!isUpdateCompanyProfileRequest(value)) return "El perfil de empresa no es valido.";
  if (!value.trade_name.trim()) return "El nombre comercial es obligatorio.";

  const fields = [
    ["legal_name", value.legal_name],
    ["trade_name", value.trade_name],
    ["tax_id", value.tax_id],
    ["phone", value.phone],
    ["email", value.email],
    ["address", value.address],
    ["city", value.city],
    ["bank_details", value.bank_details],
    ["payment_details", value.payment_details],
  ] as const;
  if (fields.some(([, field]) => hasControlCharacters(field))) {
    return "El perfil contiene caracteres no permitidos.";
  }
  if (value.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value.email.trim())) {
    return "El correo de empresa no es valido.";
  }
  if (value.phone.trim() && !/^\+?[0-9()\s.-]{7,50}$/u.test(value.phone.trim())) {
    return "El telefono de empresa no es valido.";
  }
  if (value.logo_object_key && hasControlCharacters(value.logo_object_key)) {
    return "La referencia del logo no es valida.";
  }
  return undefined;
}

const documentKeys = [
  "tax_enabled",
  "tax_rate_basis_points",
  "default_payment_method",
  "default_delivery_note",
  "default_terms",
  "revision",
  "sequences",
] as const;

const documentResponseKeys = [...documentKeys, "request_id"] as const;
const sequenceKeys = ["document_type", "prefix", "next_value", "padding", "revision"] as const;
const sequenceResponseKeys = [...sequenceKeys, "updated_at", "has_issued_documents"] as const;
const legacySequenceResponseKeys = [...sequenceKeys, "updated_at"] as const;
const documentTypes: readonly DocumentType[] = ["quote", "order", "receipt"];

function isDocumentType(value: unknown): value is DocumentType {
  return documentTypes.includes(value as DocumentType);
}

function isSequence(value: unknown, withUpdatedAt: boolean): value is DocumentSequenceInput {
  const candidate = record(value);
  if (!candidate) return false;
  if (
    !hasOnlyKeys(
      candidate,
      withUpdatedAt
        ? candidate.has_issued_documents === undefined
          ? legacySequenceResponseKeys
          : sequenceResponseKeys
        : sequenceKeys,
    )
  )
    return false;

  return (
    isDocumentType(candidate.document_type) &&
    isString(candidate.prefix, DOCUMENT_SETTINGS_LIMITS.sequence_prefix) &&
    typeof candidate.next_value === "number" &&
    Number.isSafeInteger(candidate.next_value) &&
    candidate.next_value > 0 &&
    typeof candidate.padding === "number" &&
    Number.isInteger(candidate.padding) &&
    candidate.padding >= 1 &&
    candidate.padding <= 12 &&
    isRevision(candidate.revision) &&
    (!withUpdatedAt || isString(candidate.updated_at, 64)) &&
    (candidate.has_issued_documents === undefined ||
      typeof candidate.has_issued_documents === "boolean")
  );
}

function isDocumentShape(value: unknown, withUpdatedAt: boolean): boolean {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, documentKeys)) {
    return false;
  }
  if (
    typeof candidate.tax_enabled !== "boolean" ||
    typeof candidate.tax_rate_basis_points !== "number" ||
    !Number.isInteger(candidate.tax_rate_basis_points) ||
    candidate.tax_rate_basis_points < 0 ||
    candidate.tax_rate_basis_points > 10_000 ||
    !isString(candidate.default_payment_method, DOCUMENT_SETTINGS_LIMITS.default_payment_method) ||
    !isString(candidate.default_delivery_note, DOCUMENT_SETTINGS_LIMITS.default_delivery_note) ||
    !isString(candidate.default_terms, DOCUMENT_SETTINGS_LIMITS.default_terms) ||
    !isRevision(candidate.revision) ||
    !Array.isArray(candidate.sequences) ||
    candidate.sequences.length !== documentTypes.length ||
    !candidate.sequences.every((sequence) => isSequence(sequence, withUpdatedAt))
  ) {
    return false;
  }

  const types = candidate.sequences.map(
    (sequence) => (sequence as { document_type: unknown }).document_type,
  );
  return (
    new Set(types).size === documentTypes.length &&
    documentTypes.every((type) => types.includes(type))
  );
}

export function isDocumentSettingsResponse(value: unknown): value is DocumentSettingsResponse {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, documentResponseKeys)) return false;
  return (
    isDocumentShape(withoutKeys(candidate, ["request_id"]), true) &&
    isString(candidate.request_id, 200)
  );
}

export function isUpdateDocumentSettingsRequest(
  value: unknown,
): value is UpdateDocumentSettingsRequest {
  return isDocumentShape(value, false);
}

export function validateDocumentSettingsRequest(value: unknown): string | undefined {
  if (!isUpdateDocumentSettingsRequest(value))
    return "La configuracion de documentos no es valida.";
  if (/[^\x20-\x7EÁÉÍÓÚáéíóúÑñüÜ\n\r\t]/u.test(value.default_payment_method)) {
    return "La forma de pago predeterminada no es valida.";
  }
  if (
    hasControlCharacters(value.default_delivery_note) ||
    hasControlCharacters(value.default_terms)
  ) {
    return "Los textos predeterminados contienen caracteres no permitidos.";
  }
  if (value.sequences.some((sequence) => hasControlCharacters(sequence.prefix))) {
    return "El prefijo de una secuencia no es valido.";
  }
  return undefined;
}
