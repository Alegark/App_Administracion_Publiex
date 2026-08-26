import {
  isOrderBalanceResponse,
  isPaymentListResponse,
  isPaymentMethodListResponse,
  isPaymentResponse,
  orderPaymentsBalanceEndpoint,
  orderPaymentsEndpoint,
  PAYMENT_METHODS_ENDPOINT,
  PAYMENTS_ENDPOINT,
} from "@publiex/api-contract";
import type {
  CreatePaymentRequest,
  OrderBalanceSnapshot,
  Payment,
  PaymentMethod,
} from "@publiex/api-contract";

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

export class PaymentApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(
    status: number,
    code: string | undefined,
    message = "No se pudo completar la operación de pagos.",
  ) {
    super(message);
    this.name = "PaymentApiError";
    this.status = status;
    this.code = code;
  }
}

async function expectResponse<T>(
  response: Response,
  isExpected: (value: unknown) => value is T,
  message: string,
): Promise<T> {
  const body = await readJson(response);
  if (!response.ok || !isExpected(body)) {
    throw new PaymentApiError(response.status, readErrorCode(body), message);
  }
  return body;
}

export async function listPaymentMethods(): Promise<PaymentMethod[]> {
  const response = await fetch(PAYMENT_METHODS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await expectResponse(
    response,
    isPaymentMethodListResponse,
    "No se pudieron cargar los métodos de pago.",
  );
  return [...body.methods];
}

export async function listPaymentsByOrder(orderId: string): Promise<Payment[]> {
  const response = await fetch(orderPaymentsEndpoint(orderId), {
    headers: { accept: "application/json" },
  });
  const body = await expectResponse(
    response,
    isPaymentListResponse,
    "No se pudieron cargar los pagos del pedido.",
  );
  return [...body.payments];
}

export async function getOrderPaymentBalance(orderId: string): Promise<OrderBalanceSnapshot> {
  const response = await fetch(orderPaymentsBalanceEndpoint(orderId), {
    headers: { accept: "application/json" },
  });
  const body = await expectResponse(
    response,
    isOrderBalanceResponse,
    "No se pudo cargar el saldo del pedido.",
  );
  return body.balance;
}

export async function createPayment(
  input: CreatePaymentRequest,
  idempotencyKey = input.idempotency_key ?? crypto.randomUUID(),
): Promise<Payment> {
  const payload = { ...input, idempotency_key: undefined };
  const response = await fetch(PAYMENTS_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
  const body = await expectResponse(response, isPaymentResponse, "No se pudo registrar el pago.");
  return body.payment;
}
