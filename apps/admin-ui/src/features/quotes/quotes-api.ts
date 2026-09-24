import {
  QUOTES_ENDPOINT,
  isQuoteListResponse,
  isQuoteResponse,
  quoteActionEndpoint,
  quoteEndpoint,
} from "@publiex/api-contract";
import type {
  CloseQuoteRequest,
  CreateQuoteRequest,
  PatchQuoteRequest,
  Quote,
  QuoteSummary,
  RenumberQuoteRequest,
} from "@publiex/api-contract";
import { fetchMutation } from "../../app/mutation-guard";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function readErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const error = (body as { error?: unknown }).error;
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

export class QuoteMutationError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined) {
    super("No se pudo modificar la cotizacion.");
    this.name = "QuoteMutationError";
    this.status = status;
    this.code = code;
  }
}

export interface QuoteListFilters {
  readonly customerId?: string;
  readonly q?: string;
  readonly createdFrom?: string;
}

export async function listQuotes(query?: QuoteListFilters): Promise<QuoteSummary[]> {
  const params = new URLSearchParams();
  if (query?.customerId) params.set("customer_id", query.customerId);
  if (query?.q) params.set("q", query.q);
  if (query?.createdFrom) params.set("created_from", query.createdFrom);
  const endpoint = params.toString() ? `${QUOTES_ENDPOINT}?${params.toString()}` : QUOTES_ENDPOINT;
  const response = await fetch(endpoint, { headers: { accept: "application/json" } });
  const body = await readJson(response);
  if (!response.ok || !isQuoteListResponse(body))
    throw new Error("No se pudieron cargar las cotizaciones.");
  return [...body.quotes];
}

export async function getQuote(id: string): Promise<Quote> {
  const response = await fetch(quoteEndpoint(id), { headers: { accept: "application/json" } });
  const body = await readJson(response);
  if (!response.ok || !isQuoteResponse(body)) throw new Error("No se pudo cargar la cotizacion.");
  return body.quote;
}

function mutationHeaders(revision?: number): HeadersInit {
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
    "Idempotency-Key": crypto.randomUUID(),
  };
  if (revision !== undefined) headers["If-Match"] = `"${revision}"`;
  return headers;
}

async function readMutation(response: Response): Promise<Quote> {
  const body = await readJson(response);
  if (!response.ok || !isQuoteResponse(body)) {
    throw new QuoteMutationError(response.status, readErrorCode(body));
  }
  return body.quote;
}

export async function createQuote(input: CreateQuoteRequest): Promise<Quote> {
  const response = await fetchMutation(QUOTES_ENDPOINT, {
    method: "POST",
    headers: mutationHeaders(),
    body: JSON.stringify(input),
  });
  return readMutation(response);
}

export async function updateQuote(
  id: string,
  revision: number,
  input: PatchQuoteRequest,
): Promise<Quote> {
  const response = await fetchMutation(quoteEndpoint(id), {
    method: "PATCH",
    headers: mutationHeaders(revision),
    body: JSON.stringify(input),
  });
  return readMutation(response);
}

export async function closeQuote(
  id: string,
  revision: number,
  input: CloseQuoteRequest = {},
): Promise<Quote> {
  const response = await fetchMutation(quoteActionEndpoint(id, "close"), {
    method: "POST",
    headers: mutationHeaders(revision),
    body: JSON.stringify(input),
  });
  return readMutation(response);
}

export async function reopenQuote(id: string, revision: number): Promise<Quote> {
  const response = await fetchMutation(quoteActionEndpoint(id, "reopen"), {
    method: "POST",
    headers: mutationHeaders(revision),
    body: JSON.stringify({}),
  });
  return readMutation(response);
}

export async function renumberQuote(
  id: string,
  revision: number,
  input: RenumberQuoteRequest,
): Promise<Quote> {
  const response = await fetchMutation(quoteActionEndpoint(id, "renumber"), {
    method: "POST",
    headers: mutationHeaders(revision),
    body: JSON.stringify(input),
  });
  return readMutation(response);
}
