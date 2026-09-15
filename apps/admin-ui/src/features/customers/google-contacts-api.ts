import {
  GOOGLE_CONTACTS_CONFIRM_ENDPOINT,
  GOOGLE_CONTACTS_PROPOSALS_ENDPOINT,
  GOOGLE_CONTACTS_STATUS_ENDPOINT,
  GOOGLE_CONTACTS_SYNC_ENDPOINT,
  isGoogleContactsConfirmResponse,
  isGoogleContactsProposalListResponse,
  isGoogleContactsStatusResponse,
  isGoogleContactsSyncResponse,
  type ConfirmGoogleContactProposal,
  type GoogleContactProposal,
  type GoogleContactsConnectionSnapshot,
  type GoogleContactsConfirmResponse,
  type GoogleContactProposalClassification,
  type GoogleContactProposalDecision,
  type GoogleContactsProposalListResponse,
  type GoogleContactsStatusResponse,
  type GoogleContactsSyncRunSummary,
} from "@publiex/api-contract";

import { fetchMutation } from "../../app/mutation-guard";

export class GoogleContactsCustomerApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "GoogleContactsCustomerApiError";
    this.status = status;
    this.code = code;
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function errorCode(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const error = (body as { error?: unknown }).error;
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export async function getGoogleContactsImportStatus(): Promise<GoogleContactsConnectionSnapshot> {
  const response = await fetch(GOOGLE_CONTACTS_STATUS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isGoogleContactsStatusResponse(body)) {
    throw new GoogleContactsCustomerApiError(
      "No se pudo cargar el estado de la importación.",
      response.status,
      errorCode(body),
    );
  }
  return body.connection;
}

export async function triggerGoogleContactsSync(): Promise<GoogleContactsSyncRunSummary> {
  const response = await fetchMutation(GOOGLE_CONTACTS_SYNC_ENDPOINT, {
    method: "POST",
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isGoogleContactsSyncResponse(body)) {
    throw new GoogleContactsCustomerApiError(
      "No se pudo iniciar la actualización de contactos.",
      response.status,
      errorCode(body),
    );
  }
  return body.run;
}

export interface GoogleContactsProposalListOptions {
  readonly decision?: GoogleContactProposalDecision;
  readonly classification?: GoogleContactProposalClassification;
  readonly limit?: number;
  readonly offset?: number;
}

export async function listGoogleContactsProposals(
  options: GoogleContactsProposalListOptions = {},
): Promise<GoogleContactsProposalListResponse> {
  const params = new URLSearchParams();
  if (options.decision) params.set("decision", options.decision);
  if (options.classification) params.set("classification", options.classification);
  params.set("limit", String(options.limit ?? 50));
  params.set("offset", String(options.offset ?? 0));
  const response = await fetch(`${GOOGLE_CONTACTS_PROPOSALS_ENDPOINT}?${params.toString()}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isGoogleContactsProposalListResponse(body)) {
    throw new GoogleContactsCustomerApiError(
      "No se pudieron cargar las propuestas de contactos.",
      response.status,
      errorCode(body),
    );
  }
  return body;
}

export async function confirmGoogleContactsProposals(
  proposals: readonly ConfirmGoogleContactProposal[],
): Promise<GoogleContactsConfirmResponse> {
  const response = await fetchMutation(GOOGLE_CONTACTS_CONFIRM_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": newIdempotencyKey(),
    },
    body: JSON.stringify({ proposals }),
  });
  const body = await readJson(response);
  if (!response.ok || !isGoogleContactsConfirmResponse(body)) {
    throw new GoogleContactsCustomerApiError(
      "No se pudieron confirmar las propuestas.",
      response.status,
      errorCode(body),
    );
  }
  return body;
}

export type { GoogleContactProposal, GoogleContactsStatusResponse };
