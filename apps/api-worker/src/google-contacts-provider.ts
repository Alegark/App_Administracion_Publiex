import {
  GOOGLE_CONTACTS_LIMITS,
  GOOGLE_CONTACTS_SCOPE,
  type GoogleContactsErrorCode,
} from "@publiex/api-contract";

export const GOOGLE_PEOPLE_CONNECTIONS_ENDPOINT =
  "https://people.googleapis.com/v1/people/me/connections" as const;
export const GOOGLE_PEOPLE_PAGE_SIZE = 1_000 as const;

const MAX_PROVIDER_RESPONSE_BYTES = 512 * 1024;
const PERSON_FIELDS = "names,phoneNumbers,emailAddresses,metadata";
const GROUP_PERSON_FIELDS = `${PERSON_FIELDS},memberships`;

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export interface GoogleContactsProviderConfig {
  readonly timeoutMs?: number;
  readonly sourceGroupResourceName?: string | null;
}

export interface GoogleContactNameValue {
  readonly displayName: string | null;
  readonly givenName: string | null;
  readonly familyName: string | null;
  readonly primary: boolean;
}

export interface GoogleContactPhoneValue {
  readonly value: string;
  readonly canonicalForm: string | null;
  readonly type: string | null;
  readonly primary: boolean;
}

export interface GoogleContactEmailValue {
  readonly value: string;
  readonly type: string | null;
  readonly primary: boolean;
}

export interface GoogleContactMembershipValue {
  readonly contactGroupResourceName: string | null;
}

/** Allowlisted projection of a People API Person; never the raw response. */
export interface GoogleContactPerson {
  readonly resourceName: string;
  readonly previousResourceNames: readonly string[];
  readonly etag: string | null;
  readonly updatedAt: string | null;
  readonly deleted: boolean;
  readonly names: readonly GoogleContactNameValue[];
  readonly phones: readonly GoogleContactPhoneValue[];
  readonly emails: readonly GoogleContactEmailValue[];
  readonly memberships: readonly GoogleContactMembershipValue[];
}

export interface GoogleContactsPage {
  readonly connections: readonly GoogleContactPerson[];
  readonly nextPageToken: string | null;
  readonly nextSyncToken: string | null;
}

export type GoogleContactsProviderFailureKind =
  "temporary" | "authorization" | "expired_sync_token" | "invalid_response" | "permanent";

export class GoogleContactsProviderError extends Error {
  readonly kind: GoogleContactsProviderFailureKind;
  readonly code: GoogleContactsErrorCode;
  readonly status: number | null;

  constructor(
    kind: GoogleContactsProviderFailureKind,
    code: GoogleContactsErrorCode,
    message: string,
    status: number | null = null,
  ) {
    super(message);
    this.name = "GoogleContactsProviderError";
    this.kind = kind;
    this.code = code;
    this.status = status;
  }
}

function text(value: unknown, maxLength = 500): string | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim();
  return normalized && normalized.length <= maxLength ? normalized : null;
}

function boolean(value: unknown): boolean {
  return value === true;
}

function array(value: unknown): readonly Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object" && !Array.isArray(item)),
      )
    : [];
}

function primaryFromMetadata(value: Record<string, unknown>): boolean {
  const metadata = value.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return false;
  return (metadata as Record<string, unknown>).primary === true;
}

function parsePerson(value: Record<string, unknown>): GoogleContactPerson | undefined {
  const resourceName = text(value.resourceName, GOOGLE_CONTACTS_LIMITS.max_resource_name);
  if (!resourceName) return undefined;

  const metadata =
    value.metadata && typeof value.metadata === "object" && !Array.isArray(value.metadata)
      ? (value.metadata as Record<string, unknown>)
      : {};
  const source = Array.isArray(metadata.sources)
    ? metadata.sources.find((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object" && !Array.isArray(item)),
      )
    : undefined;
  const previous = Array.isArray(metadata.previousResourceNames)
    ? metadata.previousResourceNames
        .map((item) => text(item, GOOGLE_CONTACTS_LIMITS.max_resource_name))
        .filter((item): item is string => item !== null)
        .slice(0, 4)
    : [];

  const names = array(value.names)
    .map((name) => ({
      displayName: text(name.displayName, GOOGLE_CONTACTS_LIMITS.max_display_name),
      givenName: text(name.givenName, GOOGLE_CONTACTS_LIMITS.max_display_name),
      familyName: text(name.familyName, GOOGLE_CONTACTS_LIMITS.max_display_name),
      primary: primaryFromMetadata(name),
    }))
    .filter((name) => Boolean(name.displayName || name.givenName || name.familyName))
    .slice(0, 20);

  const phones = array(value.phoneNumbers)
    .map((phone) => ({
      value: text(phone.value, GOOGLE_CONTACTS_LIMITS.max_phone) ?? "",
      canonicalForm: text(phone.canonicalForm, GOOGLE_CONTACTS_LIMITS.max_phone),
      type: text(phone.type, 80),
      primary: primaryFromMetadata(phone),
    }))
    .filter((phone) => phone.value.length > 0)
    .slice(0, GOOGLE_CONTACTS_LIMITS.max_phones_per_contact);

  const emails = array(value.emailAddresses)
    .map((email) => ({
      value: text(email.value, GOOGLE_CONTACTS_LIMITS.max_email) ?? "",
      type: text(email.type, 80),
      primary: primaryFromMetadata(email),
    }))
    .filter((email) => email.value.length > 0)
    .slice(0, 20);

  const memberships = array(value.memberships)
    .map((membership) => {
      const group = membership.contactGroupMembership;
      const groupRecord =
        group && typeof group === "object" && !Array.isArray(group)
          ? (group as Record<string, unknown>)
          : {};
      return { contactGroupResourceName: text(groupRecord.contactGroupResourceName, 300) };
    })
    .filter((membership) => membership.contactGroupResourceName !== null)
    .slice(0, 20);

  return {
    resourceName,
    previousResourceNames: previous,
    etag: text(value.etag, GOOGLE_CONTACTS_LIMITS.max_source_etag),
    updatedAt: text(source?.updateTime ?? value.updatedAt, 80),
    deleted: boolean(metadata.deleted),
    names,
    phones,
    emails,
    memberships,
  };
}

async function readJsonBounded(response: Response): Promise<Record<string, unknown> | undefined> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_PROVIDER_RESPONSE_BYTES)
    return undefined;
  let raw: string;
  try {
    raw = await response.text();
  } catch {
    return undefined;
  }
  if (new TextEncoder().encode(raw).byteLength > MAX_PROVIDER_RESPONSE_BYTES) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

function hasExpiredSyncToken(body: Record<string, unknown>): boolean {
  const error = body.error;
  if (!error || typeof error !== "object" || Array.isArray(error)) return false;
  const candidate = error as Record<string, unknown>;
  const message = typeof candidate.message === "string" ? candidate.message : "";
  const status = typeof candidate.status === "string" ? candidate.status : "";
  const details = JSON.stringify(candidate.details ?? "");
  return /expired_sync_token|expired sync token/i.test(`${message} ${status} ${details}`);
}

function classifyFailure(
  response: Response,
  body: Record<string, unknown> = {},
): GoogleContactsProviderError {
  if (hasExpiredSyncToken(body) || response.status === 410) {
    return new GoogleContactsProviderError(
      "expired_sync_token",
      "expired_sync_token",
      "El cursor de Google expiró y requiere una lectura completa.",
      response.status,
    );
  }
  if (response.status === 401 || response.status === 403) {
    return new GoogleContactsProviderError(
      "authorization",
      "reauthorization_required",
      "La autorización de Google requiere reautorización.",
      response.status,
    );
  }
  if (response.status === 408 || response.status === 429 || response.status >= 500) {
    return new GoogleContactsProviderError(
      "temporary",
      "temporary",
      "Google no respondió temporalmente.",
      response.status,
    );
  }
  return new GoogleContactsProviderError(
    "permanent",
    "authorization",
    "Google rechazó la lectura de contactos.",
    response.status,
  );
}

function timeoutSignal(timeoutMs: number): AbortSignal | undefined {
  if (typeof AbortSignal === "undefined" || typeof AbortSignal.timeout !== "function")
    return undefined;
  return AbortSignal.timeout(timeoutMs);
}

export class GoogleContactsProvider {
  readonly id = "google_people" as const;
  private readonly fetchImpl: FetchLike;
  private readonly config: GoogleContactsProviderConfig;

  constructor(config: GoogleContactsProviderConfig = {}, fetchImpl?: FetchLike) {
    this.config = config;
    this.fetchImpl = fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  async listConnections(
    accessToken: string,
    syncToken?: string | null,
    pageToken?: string | null,
  ): Promise<GoogleContactsPage> {
    if (!accessToken.trim() || accessToken.length > 8_000) {
      throw new GoogleContactsProviderError(
        "authorization",
        "reauthorization_required",
        "La sesión de Google no es válida.",
      );
    }
    const group = this.config.sourceGroupResourceName?.trim() || "";
    const params = new URLSearchParams({
      pageSize: String(GOOGLE_PEOPLE_PAGE_SIZE),
      personFields: group ? GROUP_PERSON_FIELDS : PERSON_FIELDS,
      sources: "READ_SOURCE_TYPE_CONTACT",
    });
    if (syncToken) params.set("syncToken", syncToken);
    else if (!pageToken) params.set("requestSyncToken", "true");
    if (pageToken) params.set("pageToken", pageToken);

    let response: Response;
    try {
      response = await this.fetchImpl(
        `${GOOGLE_PEOPLE_CONNECTIONS_ENDPOINT}?${params.toString()}`,
        {
          method: "GET",
          headers: { accept: "application/json", authorization: `Bearer ${accessToken}` },
          signal: timeoutSignal(Math.min(Math.max(this.config.timeoutMs ?? 4_000, 500), 10_000)),
        },
      );
    } catch {
      throw new GoogleContactsProviderError(
        "temporary",
        "temporary",
        "Google no respondió temporalmente.",
      );
    }
    const body = await readJsonBounded(response);
    if (!body) {
      throw new GoogleContactsProviderError(
        "invalid_response",
        "invalid_response",
        "La respuesta de Google supera el límite permitido.",
      );
    }
    if (!response.ok) throw classifyFailure(response, body);
    if (Object.keys(body).length === 0 && response.status !== 200) {
      throw new GoogleContactsProviderError(
        "invalid_response",
        "invalid_response",
        "La respuesta de Google no es válida.",
        response.status,
      );
    }
    const connections = array(body.connections)
      .map(parsePerson)
      .filter((person): person is GoogleContactPerson => person !== undefined);
    const nextPageToken =
      body.nextPageToken === undefined || body.nextPageToken === null
        ? null
        : text(body.nextPageToken, 2_000);
    if (body.nextPageToken !== undefined && body.nextPageToken !== null && !nextPageToken) {
      throw new GoogleContactsProviderError(
        "invalid_response",
        "invalid_response",
        "La paginación de Google no es válida.",
      );
    }
    const nextSyncToken =
      body.nextSyncToken === undefined || body.nextSyncToken === null
        ? null
        : text(body.nextSyncToken, 2_000);
    if (body.nextSyncToken !== undefined && body.nextSyncToken !== null && !nextSyncToken) {
      throw new GoogleContactsProviderError(
        "invalid_response",
        "invalid_response",
        "El cursor de Google no es válido.",
      );
    }
    return { connections, nextPageToken, nextSyncToken };
  }

  isInConfiguredGroup(person: GoogleContactPerson): boolean {
    const group = this.config.sourceGroupResourceName?.trim();
    return (
      person.deleted ||
      !group ||
      person.memberships.some((membership) => membership.contactGroupResourceName === group)
    );
  }
}

export function googleContactsProviderHasRequiredScope(scopes: readonly string[]): boolean {
  return scopes.includes(GOOGLE_CONTACTS_SCOPE);
}
