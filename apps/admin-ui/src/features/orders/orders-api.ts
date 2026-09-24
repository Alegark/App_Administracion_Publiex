import {
  isOrderListResponse,
  isOrderResponse,
  isReceiptResponse,
  orderActionEndpoint,
  orderEndpoint,
  orderFromQuoteEndpoint,
  orderReceiptEndpoint,
  ORDERS_ENDPOINT,
} from "@publiex/api-contract";
import type {
  CreateOrderRequest,
  CreateReceiptRequest,
  Order,
  OrderSummary,
  OrderStatus,
  PatchOrderRequest,
  Receipt,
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

export class OrderMutationError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, code: string | undefined) {
    super("No se pudo modificar el pedido.");
    this.name = "OrderMutationError";
    this.status = status;
    this.code = code;
  }
}

export async function listOrders(query?: {
  customerId?: string;
  q?: string;
}): Promise<OrderSummary[]> {
  const params = new URLSearchParams();
  if (query?.customerId) params.set("customer_id", query.customerId);
  if (query?.q) params.set("q", query.q);
  const endpoint = params.toString() ? `${ORDERS_ENDPOINT}?${params.toString()}` : ORDERS_ENDPOINT;
  const response = await fetch(endpoint, { headers: { accept: "application/json" } });
  const body = await readJson(response);
  if (!response.ok || !isOrderListResponse(body)) {
    throw new Error("No se pudieron cargar los pedidos.");
  }
  return [...body.orders];
}

export async function getOrder(id: string): Promise<Order> {
  const response = await fetch(orderEndpoint(id), { headers: { accept: "application/json" } });
  const body = await readJson(response);
  if (!response.ok || !isOrderResponse(body)) throw new Error("No se pudo cargar el pedido.");
  return body.order;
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

async function readMutation(response: Response): Promise<Order> {
  const body = await readJson(response);
  if (!response.ok || !isOrderResponse(body)) {
    throw new OrderMutationError(response.status, readErrorCode(body));
  }
  return body.order;
}

export async function createOrder(input: CreateOrderRequest): Promise<Order> {
  const response = await fetchMutation(ORDERS_ENDPOINT, {
    method: "POST",
    headers: mutationHeaders(),
    body: JSON.stringify(input),
  });
  return readMutation(response);
}

export async function updateOrder(
  id: string,
  revision: number,
  input: PatchOrderRequest,
): Promise<Order> {
  const response = await fetchMutation(orderEndpoint(id), {
    method: "PATCH",
    headers: mutationHeaders(revision),
    body: JSON.stringify(input),
  });
  return readMutation(response);
}

export async function deleteOrder(id: string, revision: number): Promise<void> {
  const response = await fetchMutation(orderEndpoint(id), {
    method: "DELETE",
    headers: mutationHeaders(revision),
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new OrderMutationError(response.status, readErrorCode(body));
  }
}

export async function setOrderStatus(
  id: string,
  revision: number,
  status: OrderStatus,
): Promise<Order> {
  const response = await fetchMutation(orderActionEndpoint(id, "status"), {
    method: "POST",
    headers: mutationHeaders(revision),
    body: JSON.stringify({ status }),
  });
  return readMutation(response);
}

export async function setOrderCutRequested(
  id: string,
  revision: number,
  requested: boolean,
): Promise<Order> {
  const response = await fetchMutation(orderActionEndpoint(id, "cut-requested"), {
    method: "POST",
    headers: mutationHeaders(revision),
    body: JSON.stringify({ requested }),
  });
  return readMutation(response);
}

export async function convertQuoteToOrder(quoteId: string): Promise<Order> {
  const response = await fetchMutation(orderFromQuoteEndpoint(quoteId), {
    method: "POST",
    headers: mutationHeaders(),
    body: JSON.stringify({}),
  });
  return readMutation(response);
}

export async function getLatestOrderReceipt(orderId: string): Promise<Receipt> {
  const response = await fetchMutation(orderReceiptEndpoint(orderId), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isReceiptResponse(body)) {
    throw new Error("No se pudo cargar el recibo.");
  }
  return body.receipt;
}

export async function createOrderReceipt(
  orderId: string,
  input: CreateReceiptRequest = {},
): Promise<Receipt> {
  const response = await fetchMutation(orderReceiptEndpoint(orderId), {
    method: "POST",
    headers: mutationHeaders(),
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isReceiptResponse(body)) {
    throw new OrderMutationError(response.status, readErrorCode(body));
  }
  return body.receipt;
}
