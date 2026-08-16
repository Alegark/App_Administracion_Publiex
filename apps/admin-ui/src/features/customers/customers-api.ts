import {
  CUSTOMERS_ENDPOINT,
  isCustomerListResponse,
  isCustomerResponse,
} from "@publiex/api-contract";
import type { CreateCustomerRequest, Customer } from "@publiex/api-contract";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export async function listCustomers(): Promise<Customer[]> {
  const response = await fetch(CUSTOMERS_ENDPOINT, { headers: { accept: "application/json" } });
  const body = await readJson(response);
  if (!response.ok || !isCustomerListResponse(body)) {
    throw new Error("No se pudieron cargar los clientes.");
  }

  return body.customers as Customer[];
}

export async function createCustomer(input: CreateCustomerRequest): Promise<Customer> {
  const response = await fetch(CUSTOMERS_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isCustomerResponse(body)) {
    throw new Error("No se pudo guardar el cliente.");
  }

  return body.customer;
}
