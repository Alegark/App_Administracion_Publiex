import {
  CUSTOMERS_ENDPOINT,
  customerEndpoint,
  customerInsightsEndpoint,
  customerNoteEndpoint,
  customerNotesEndpoint,
  isCustomerListResponse,
  isCustomerInsightsResponse,
  isCustomerNoteResponse,
  isCustomerNotesResponse,
  isCustomerResponse,
} from "@publiex/api-contract";
import type {
  CreateCustomerRequest,
  CreateCustomerNoteRequest,
  Customer,
  CustomerListQuery,
  CustomerInsights,
  CustomerNote,
  CustomerSummary,
  PatchCustomerNoteRequest,
  PatchCustomerRequest,
} from "@publiex/api-contract";
import { fetchMutation } from "../../app/mutation-guard";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export type CustomerListRequest = Partial<Omit<CustomerListQuery, "limit" | "offset">> &
  Partial<Pick<CustomerListQuery, "limit" | "offset">>;

export async function listCustomers(query: CustomerListRequest = {}): Promise<CustomerSummary[]> {
  const params: string[] = [];
  if (query.q) params.push(`q=${encodeURIComponent(query.q)}`);
  if (query.type) params.push(`type=${encodeURIComponent(query.type)}`);
  if (query.balance) params.push(`balance=${encodeURIComponent(query.balance)}`);
  if (query.inactive_months !== undefined) {
    params.push(`inactive_months=${String(query.inactive_months)}`);
  }
  if (query.inactive_before) {
    params.push(`inactive_before=${encodeURIComponent(query.inactive_before)}`);
  }
  if (query.min_spend_minor !== undefined) {
    params.push(`min_spend_minor=${String(query.min_spend_minor)}`);
  }
  if (query.min_orders !== undefined) params.push(`min_orders=${String(query.min_orders)}`);
  params.push(`limit=${query.limit ?? 50}`);
  params.push(`offset=${query.offset ?? 0}`);
  const url = `${CUSTOMERS_ENDPOINT}?${params.join("&")}`;
  const response = await fetch(url, { headers: { accept: "application/json" } });
  const body = await readJson(response);
  if (!response.ok || !isCustomerListResponse(body)) {
    throw new Error("No se pudieron cargar los clientes.");
  }

  return [...body.customers];
}

export async function getCustomer(id: string): Promise<Customer> {
  const response = await fetch(customerEndpoint(id), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerResponse(body)) {
    throw new Error("No se pudo cargar el cliente.");
  }

  return body.customer;
}

export async function getCustomerInsights(id: string): Promise<CustomerInsights> {
  const response = await fetch(customerInsightsEndpoint(id), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerInsightsResponse(body)) {
    throw new Error("No se pudieron cargar los datos comerciales del cliente.");
  }

  return body.insights;
}

export async function createCustomer(input: CreateCustomerRequest): Promise<Customer> {
  const response = await fetchMutation(CUSTOMERS_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerResponse(body)) {
    throw new Error("No se pudo guardar el cliente.");
  }

  return body.customer;
}

export async function updateCustomer(
  id: string,
  revision: number,
  patch: PatchCustomerRequest,
): Promise<Customer> {
  const response = await fetchMutation(customerEndpoint(id), {
    method: "PATCH",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "If-Match": `"${revision}"`,
    },
    body: JSON.stringify(patch),
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerResponse(body)) {
    throw new Error("No se pudo actualizar el cliente.");
  }

  return body.customer;
}

export async function archiveCustomer(id: string, revision: number): Promise<void> {
  const response = await fetchMutation(customerEndpoint(id), {
    method: "DELETE",
    headers: {
      accept: "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "If-Match": `"${revision}"`,
    },
  });
  if (response.status !== 204) {
    throw new Error("No se pudo archivar el cliente.");
  }
}

export async function listCustomerNotes(customerId: string): Promise<CustomerNote[]> {
  const response = await fetchMutation(customerNotesEndpoint(customerId), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerNotesResponse(body)) {
    throw new Error("No se pudieron cargar las notas del cliente.");
  }

  return [...body.notes];
}

export async function createCustomerNote(
  customerId: string,
  input: CreateCustomerNoteRequest,
): Promise<CustomerNote> {
  const response = await fetchMutation(customerNotesEndpoint(customerId), {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerNoteResponse(body)) {
    throw new Error("No se pudo guardar la nota del cliente.");
  }

  return body.note;
}

export async function updateCustomerNote(
  customerId: string,
  noteId: string,
  revision: number,
  patch: PatchCustomerNoteRequest,
): Promise<CustomerNote> {
  const response = await fetchMutation(customerNoteEndpoint(customerId, noteId), {
    method: "PATCH",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": crypto.randomUUID(),
      "If-Match": `"${revision}"`,
    },
    body: JSON.stringify(patch),
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerNoteResponse(body)) {
    throw new Error("No se pudo actualizar la nota del cliente.");
  }

  return body.note;
}
