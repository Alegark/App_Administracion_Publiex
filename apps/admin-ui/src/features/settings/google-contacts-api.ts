import {
  GOOGLE_CONTACTS_DISCONNECT_ENDPOINT,
  GOOGLE_CONTACTS_OAUTH_START_ENDPOINT,
  GOOGLE_CONTACTS_STATUS_ENDPOINT,
  isGoogleContactsOAuthStartResponse,
  isGoogleContactsStatusResponse,
  type GoogleContactsConnectionSnapshot,
  type GoogleContactsOAuthStartResponse,
  type GoogleContactsStatusResponse,
} from "@publiex/api-contract";

import { fetchMutation } from "../../app/mutation-guard";
import { googleContactsErrorCode, readGoogleContactsJson } from "../google-contacts-response";

export class GoogleContactsSettingsApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "GoogleContactsSettingsApiError";
    this.status = status;
    this.code = code;
  }
}

export async function getGoogleContactsStatus(): Promise<GoogleContactsConnectionSnapshot> {
  const response = await fetch(GOOGLE_CONTACTS_STATUS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readGoogleContactsJson(response);
  if (!response.ok || !isGoogleContactsStatusResponse(body)) {
    throw new GoogleContactsSettingsApiError(
      "No se pudo cargar el estado de Google Contacts.",
      response.status,
      googleContactsErrorCode(body),
    );
  }
  return body.connection;
}

export async function startGoogleContactsOAuth(): Promise<GoogleContactsOAuthStartResponse> {
  const response = await fetchMutation(GOOGLE_CONTACTS_OAUTH_START_ENDPOINT, {
    method: "POST",
    headers: { accept: "application/json" },
  });
  const body = await readGoogleContactsJson(response);
  if (!response.ok || !isGoogleContactsOAuthStartResponse(body)) {
    throw new GoogleContactsSettingsApiError(
      "No se pudo iniciar la conexión de Google Contacts.",
      response.status,
      googleContactsErrorCode(body),
    );
  }
  return body;
}

function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export async function disconnectGoogleContacts(): Promise<void> {
  const response = await fetchMutation(GOOGLE_CONTACTS_DISCONNECT_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": newIdempotencyKey(),
    },
    body: JSON.stringify({ confirm: true }),
  });
  const body = await readGoogleContactsJson(response);
  if (!response.ok) {
    throw new GoogleContactsSettingsApiError(
      "No se pudo desconectar Google Contacts.",
      response.status,
      googleContactsErrorCode(body),
    );
  }
}

export type { GoogleContactsStatusResponse };
