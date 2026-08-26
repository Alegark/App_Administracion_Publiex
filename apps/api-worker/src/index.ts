import {
  CONTROL_ENDPOINT,
  CONTROL_SETTINGS_ENDPOINT,
  CATEGORIES_ENDPOINT,
  CUSTOMERS_ENDPOINT,
  MARKETING_CAMPAIGNS_ENDPOINT,
  PRODUCTS_ENDPOINT,
  HEALTH_ENDPOINT,
  SESSION_ENDPOINT,
  PAYMENTS_ENDPOINT,
  PAYMENT_METHODS_ENDPOINT,
  isControlSettingsWriteRequest,
  isCreateCategoryRequest,
  isCreateCustomerNoteRequest,
  isCreateCustomerRequest,
  isPatchCategoryRequest,
  isPatchCustomerNoteRequest,
  isPatchCustomerRequest,
  isCreateMarketingCampaignRequest,
  isPatchMarketingCampaignRequest,
  parseCustomerListQuery,
  parseProductListQuery,
  isCreateProductRequest,
  isPatchProductRequest,
  QUOTES_ENDPOINT,
  isCloseQuoteRequest,
  isCreateQuoteRequest,
  isPatchQuoteRequest,
  ORDERS_ENDPOINT,
  isCreateOrderRequest,
  isPatchOrderRequest,
  isSetOrderStatusRequest,
  isSetOrderCutRequestedRequest,
  isCreatePaymentRequest,
  type CreatePaymentRequest,
} from "@publiex/api-contract";
import { QuoteCalculationError } from "@publiex/domain";
import { verifyAccessRequest } from "./access-auth";
import type { AccessAuthContext } from "./access-auth";
import {
  CategoryRepository,
  CategorySlugConflictError,
  CategoryValidationError,
} from "./category-repository";
import { CustomerNoteRepository } from "./customer-note-repository";
import { CustomerRepository } from "./customer-repository";
import { MarketingCampaignRepository, MarketingValidationError } from "./marketing-repository";
import { QuoteRepository, QuoteTransitionError, QuoteValidationError } from "./quote-repository";
import {
  OrderConversionConflictError,
  OrderRepository,
  OrderTransitionError,
  OrderValidationError,
} from "./order-repository";
import {
  OrderDeliveredWithBalanceError,
  OrderNotFoundError,
  PaymentExceedsBalanceError,
  PaymentRepository,
  PaymentValidationError,
  UnsupportedCurrencyError,
} from "./payment-repository";
import {
  ProductRepository,
  ProductSlugConflictError,
  ProductValidationError,
  DuplicateDiscountSortOrderError,
  DuplicateVariantSortOrderError,
} from "./product-repository";
import { isUuid, withIdempotency } from "./idempotency";
import {
  IdempotencyConflictError,
  RecordNotFoundError,
  RevisionConflictError,
  SettingsRepository,
  TursoUnavailableError,
} from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";
import { createTursoExecutor } from "./turso-executor";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
} as const;

const PAYMENTS_BY_ORDER_PREFIX = `${PAYMENTS_ENDPOINT}/by-order/`;

function json(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(JSON_HEADERS)) headers.set(name, value);

  return Response.json(body, { ...init, headers });
}

function errorResponse(
  code:
    | "VALIDATION_ERROR"
    | "PAYMENT_EXCEEDS_BALANCE"
    | "PRECONDITION_REQUIRED"
    | "IDEMPOTENCY_CONFLICT"
    | "REVISION_CONFLICT"
    | "INVALID_TRANSITION"
    | "NOT_FOUND"
    | "METHOD_NOT_ALLOWED"
    | "UNAUTHORIZED"
    | "SERVICE_UNAVAILABLE"
    | "INTERNAL",
  message: string,
  requestId: string,
  status: number,
): Response {
  return json({ error: { code, message, request_id: requestId } }, { status });
}

function parseIfMatch(value: string | null): number | undefined {
  if (!value) return undefined;
  const match = /^"([1-9]\d*)"$/.exec(value);
  if (!match) return undefined;
  const revision = Number(match[1]);
  return Number.isSafeInteger(revision) ? revision : undefined;
}

function decodePathSegment(value: string): string | undefined {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

function withPaymentIdempotencyKey(
  body: unknown,
  idempotencyKey: string,
): CreatePaymentRequest | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const candidate = body as Record<string, unknown>;
  const bodyKey = candidate.idempotency_key;
  if (bodyKey !== undefined && bodyKey !== null && bodyKey !== idempotencyKey) return undefined;

  const request = { ...candidate, idempotency_key: idempotencyKey };
  return isCreatePaymentRequest(request) ? request : undefined;
}

class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

function paymentErrorResponse(error: unknown, requestId: string): Response {
  if (error instanceof PaymentExceedsBalanceError) {
    return errorResponse(
      "PAYMENT_EXCEEDS_BALANCE",
      "El pago supera el saldo pendiente.",
      requestId,
      409,
    );
  }
  if (error instanceof OrderDeliveredWithBalanceError) {
    return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
  }
  if (error instanceof OrderNotFoundError) {
    return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
  }
  if (error instanceof IdempotencyConflictError) {
    return errorResponse(
      "IDEMPOTENCY_CONFLICT",
      "La clave de idempotencia no coincide.",
      requestId,
      409,
    );
  }
  if (error instanceof PaymentValidationError || error instanceof UnsupportedCurrencyError) {
    return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
  }
  return errorResponse(
    "SERVICE_UNAVAILABLE",
    "No se pudo completar la operacion de pagos.",
    requestId,
    503,
  );
}

export interface WorkerDeps {
  readonly version?: string;
  readonly accessAuth?: Omit<AccessAuthContext, "accessTeamDomain" | "accessAud">;
  readonly turso?: {
    readonly executor?: TursoExecutor;
    readonly clock?: TursoClock;
  };
}

export interface WorkerEnv {
  readonly ACCESS_TEAM_DOMAIN?: string;
  readonly ACCESS_AUD?: string;
  readonly TURSO_DATABASE_URL?: string;
  readonly TURSO_AUTH_TOKEN?: string;
}

export function createWorkerRequestHandler(deps: WorkerDeps = {}) {
  const version = deps.version ?? "0.0.0";

  return async function handleRequest(request: Request, env: WorkerEnv = {}): Promise<Response> {
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);

    const executor =
      deps.turso?.executor ??
      (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN
        ? createTursoExecutor(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN)
        : undefined);

    const accessContext: AccessAuthContext = {
      accessTeamDomain: env.ACCESS_TEAM_DOMAIN,
      accessAud: env.ACCESS_AUD,
      jwks: deps.accessAuth?.jwks,
      nowSeconds: deps.accessAuth?.nowSeconds,
    };

    if (request.method === "GET" && url.pathname === HEALTH_ENDPOINT) {
      return json({
        service: "publiex-admin",
        status: "ok",
        version,
        request_id: requestId,
      });
    }

    if (url.pathname === SESSION_ENDPOINT) {
      if (request.method !== "GET") {
        return json(
          {
            error: {
              code: "METHOD_NOT_ALLOWED",
              message: "Metodo no permitido para esta ruta.",
              request_id: requestId,
            },
          },
          { status: 405 },
        );
      }

      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) {
        return json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Acceso no autorizado.",
              request_id: requestId,
            },
          },
          { status: 401 },
        );
      }

      return json({
        user: {
          id: identity.subject,
          display_name: identity.email,
          roles: ["owner_admin"],
        },
        request_id: requestId,
      });
    }

    if (url.pathname === CONTROL_ENDPOINT) {
      if (request.method !== "GET") {
        return json(
          {
            error: {
              code: "METHOD_NOT_ALLOWED",
              message: "Metodo no permitido para esta ruta.",
              request_id: requestId,
            },
          },
          { status: 405 },
        );
      }

      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) {
        return json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Acceso no autorizado.",
              request_id: requestId,
            },
          },
          { status: 401 },
        );
      }

      return json({ authorized: true, request_id: requestId });
    }

    if (url.pathname === CONTROL_SETTINGS_ENDPOINT) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) {
        return json(
          {
            error: {
              code: "UNAUTHORIZED",
              message: "Acceso no autorizado.",
              request_id: requestId,
            },
          },
          { status: 401 },
        );
      }

      if (!executor) {
        return json(
          {
            error: {
              code: "SERVICE_UNAVAILABLE",
              message: "La base de datos no esta configurada.",
              request_id: requestId,
            },
          },
          { status: 503 },
        );
      }

      const repository = new SettingsRepository(executor, deps.turso?.clock);

      if (request.method === "GET") {
        const key = url.searchParams.get("key");
        if (!key) {
          return json(
            {
              error: {
                code: "NOT_FOUND",
                message: "Falta la clave solicitada.",
                request_id: requestId,
              },
            },
            { status: 404 },
          );
        }

        try {
          const setting = await repository.get(key);
          if (!setting) {
            return json(
              {
                error: {
                  code: "NOT_FOUND",
                  message: "La clave solicitada no existe.",
                  request_id: requestId,
                },
              },
              { status: 404 },
            );
          }

          return json({ ...setting, request_id: requestId });
        } catch {
          return json(
            {
              error: {
                code: "SERVICE_UNAVAILABLE",
                message: "No se pudo leer la configuracion.",
                request_id: requestId,
              },
            },
            { status: 503 },
          );
        }
      }

      if (request.method === "PUT") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return json(
            {
              error: {
                code: "INTERNAL",
                message: "El cuerpo no es JSON valido.",
                request_id: requestId,
              },
            },
            { status: 400 },
          );
        }

        if (!isControlSettingsWriteRequest(body)) {
          return json(
            {
              error: {
                code: "INTERNAL",
                message: "La solicitud requiere clave y valor.",
                request_id: requestId,
              },
            },
            { status: 400 },
          );
        }

        try {
          const setting = await repository.put(body.key, body.value, identity.subject, requestId);
          return json({ ...setting, request_id: requestId });
        } catch (error) {
          if (error instanceof RevisionConflictError) {
            return json(
              {
                error: {
                  code: "REVISION_CONFLICT",
                  message: "La configuracion cambio antes de guardar.",
                  request_id: requestId,
                },
              },
              { status: 409 },
            );
          }

          if (error instanceof TursoUnavailableError) {
            return json(
              {
                error: {
                  code: "SERVICE_UNAVAILABLE",
                  message: "No se pudo guardar la configuracion.",
                  request_id: requestId,
                },
              },
              { status: 503 },
            );
          }

          throw error;
        }
      }

      return json(
        {
          error: {
            code: "METHOD_NOT_ALLOWED",
            message: "Metodo no permitido para esta ruta.",
            request_id: requestId,
          },
        },
        { status: 405 },
      );
    }

    if (url.pathname === PRODUCTS_ENDPOINT || url.pathname.startsWith(`${PRODUCTS_ENDPOINT}/`)) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new ProductRepository(executor, deps.turso?.clock);

      if (url.pathname === PRODUCTS_ENDPOINT && request.method === "GET") {
        const query = parseProductListQuery(url.searchParams);
        if (!query) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de consulta no son validos.",
            requestId,
            400,
          );
        }
        try {
          const page = await repository.list(query);
          return json({ ...page, request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar los productos.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === PRODUCTS_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateProductRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "El producto no es valido.", requestId, 400);
        }
        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "products:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new ProductRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { product: result.value, request_id: requestId },
            { status: 201, headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (
            error instanceof ProductSlugConflictError ||
            error instanceof ProductValidationError ||
            error instanceof DuplicateVariantSortOrderError ||
            error instanceof DuplicateDiscountSortOrderError
          ) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar el producto.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === PRODUCTS_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(PRODUCTS_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }

      if (request.method === "GET") {
        try {
          const product = await repository.get(id);
          if (!product) {
            return errorResponse("NOT_FOUND", "El producto solicitado no existe.", requestId, 404);
          }
          return json(
            { product, request_id: requestId },
            { headers: { ETag: `"${product.revision}"` } },
          );
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el producto.",
            requestId,
            503,
          );
        }
      }

      if (request.method !== "PATCH") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
      if (expectedRevision === undefined) {
        return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
      }
      const key = request.headers.get("Idempotency-Key");
      if (!isUuid(key)) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Falta una clave de idempotencia UUID.",
          requestId,
          400,
        );
      }
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isPatchProductRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "El producto no es valido.", requestId, 400);
      }
      try {
        const result = await withIdempotency(
          executor,
          deps.turso?.clock ?? {
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          },
          `products:${id}:patch`,
          key,
          identity.subject,
          { id, revision: expectedRevision, body },
          (transaction) =>
            new ProductRepository(transaction, deps.turso?.clock).update(
              id,
              body,
              expectedRevision,
              identity.subject,
              requestId,
            ),
        );
        return json(
          { product: result.value, request_id: requestId },
          { headers: { ETag: `"${result.value.revision}"` } },
        );
      } catch (error) {
        if (error instanceof IdempotencyConflictError) {
          return errorResponse(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia no coincide.",
            requestId,
            409,
          );
        }
        if (error instanceof RevisionConflictError) {
          return errorResponse(
            "REVISION_CONFLICT",
            "El producto cambio antes de guardar.",
            requestId,
            409,
          );
        }
        if (error instanceof RecordNotFoundError) {
          return errorResponse("NOT_FOUND", "El producto solicitado no existe.", requestId, 404);
        }
        if (
          error instanceof ProductSlugConflictError ||
          error instanceof ProductValidationError ||
          error instanceof DuplicateVariantSortOrderError ||
          error instanceof DuplicateDiscountSortOrderError
        ) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo actualizar el producto.",
          requestId,
          503,
        );
      }
    }

    if (
      url.pathname === MARKETING_CAMPAIGNS_ENDPOINT ||
      url.pathname.startsWith(`${MARKETING_CAMPAIGNS_ENDPOINT}/`)
    ) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new MarketingCampaignRepository(executor, deps.turso?.clock);

      if (url.pathname === MARKETING_CAMPAIGNS_ENDPOINT && request.method === "GET") {
        try {
          return json({ campaigns: await repository.list(), request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar las campañas.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === MARKETING_CAMPAIGNS_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateMarketingCampaignRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "La campaña no es valida.", requestId, 400);
        }
        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "marketing:campaigns:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new MarketingCampaignRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { campaign: result.value, request_id: requestId },
            { status: 201, headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof MarketingValidationError) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la campaña.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === MARKETING_CAMPAIGNS_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(MARKETING_CAMPAIGNS_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }

      if (request.method === "GET") {
        try {
          const campaign = await repository.get(id);
          return json(
            { campaign, request_id: requestId },
            { headers: { ETag: `"${campaign.revision}"` } },
          );
        } catch (error) {
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer la campaña.",
            requestId,
            503,
          );
        }
      }

      if (request.method !== "PATCH") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }
      const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
      if (expectedRevision === undefined) {
        return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
      }
      const key = request.headers.get("Idempotency-Key");
      if (!isUuid(key)) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Falta una clave de idempotencia UUID.",
          requestId,
          400,
        );
      }
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isPatchMarketingCampaignRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "La campaña no es valida.", requestId, 400);
      }
      try {
        const result = await withIdempotency(
          executor,
          deps.turso?.clock ?? {
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          },
          `marketing:campaigns:${id}:patch`,
          key,
          identity.subject,
          { id, revision: expectedRevision, body },
          (transaction) =>
            new MarketingCampaignRepository(transaction, deps.turso?.clock).update(
              id,
              body,
              expectedRevision,
              identity.subject,
              requestId,
            ),
        );
        return json(
          { campaign: result.value, request_id: requestId },
          { headers: { ETag: `"${result.value.revision}"` } },
        );
      } catch (error) {
        if (error instanceof IdempotencyConflictError) {
          return errorResponse(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia no coincide.",
            requestId,
            409,
          );
        }
        if (error instanceof RevisionConflictError) {
          return errorResponse(
            "REVISION_CONFLICT",
            "La campaña cambio antes de guardar.",
            requestId,
            409,
          );
        }
        if (error instanceof RecordNotFoundError) {
          return errorResponse("NOT_FOUND", "La campaña solicitada no existe.", requestId, 404);
        }
        if (error instanceof MarketingValidationError) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo actualizar la campaña.",
          requestId,
          503,
        );
      }
    }

    if (url.pathname === ORDERS_ENDPOINT || url.pathname.startsWith(`${ORDERS_ENDPOINT}/`)) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }
      const clock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      const repository = new OrderRepository(executor, clock);
      const runOrderMutation = async (
        operation: () => Promise<import("./order-repository").Order>,
        status = 200,
      ): Promise<Response> => {
        try {
          const order = await operation();
          return json(
            { order, request_id: requestId },
            { status, headers: { ETag: `"${order.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof RevisionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "El pedido cambio antes de guardar.",
              requestId,
              409,
            );
          if (error instanceof RecordNotFoundError)
            return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
          if (error instanceof OrderTransitionError)
            return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
          if (error instanceof OrderValidationError || error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof OrderConversionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "La cotizacion ya fue convertida.",
              requestId,
              409,
            );
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo modificar el pedido.",
            requestId,
            503,
          );
        }
      };

      if (url.pathname === ORDERS_ENDPOINT) {
        if (request.method === "GET") {
          try {
            return json({ orders: await repository.list(), request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron listar los pedidos.",
              requestId,
              503,
            );
          }
        }
        if (request.method !== "POST")
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateOrderRequest(body))
          return errorResponse("VALIDATION_ERROR", "El pedido no es valido.", requestId, 400);
        try {
          const order = await repository.create(body, identity.subject, requestId, key);
          return json(
            { order, request_id: requestId },
            { status: 201, headers: { ETag: `"${order.revision}"` } },
          );
        } catch (error) {
          return runOrderMutation(async () => {
            throw error;
          });
        }
      }

      const segments = url.pathname.slice(ORDERS_ENDPOINT.length + 1).split("/");
      if (segments[0] === "from-quote") {
        if (segments.length !== 2 || request.method !== "POST")
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        const quoteId = decodePathSegment(segments[1] ?? "");
        if (!quoteId)
          return errorResponse(
            "VALIDATION_ERROR",
            "El identificador no es valido.",
            requestId,
            400,
          );
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (
          !body ||
          typeof body !== "object" ||
          Array.isArray(body) ||
          Object.keys(body).length !== 0
        )
          return errorResponse("VALIDATION_ERROR", "El cuerpo debe estar vacio.", requestId, 400);
        return runOrderMutation(
          () => repository.convertQuote(quoteId, identity.subject, requestId, key),
          201,
        );
      }
      if (segments.length < 1 || segments.length > 2)
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      const id = decodePathSegment(segments[0] ?? "");
      if (!id)
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      const action = segments.length === 2 ? segments[1] : undefined;
      if (action !== undefined && action !== "status" && action !== "cut-requested")
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      if (action === undefined && request.method === "GET") {
        try {
          const order = await repository.get(id);
          if (!order)
            return errorResponse("NOT_FOUND", "El pedido solicitado no existe.", requestId, 404);
          return json(
            { order, request_id: requestId },
            { headers: { ETag: `"${order.revision}"` } },
          );
        } catch {
          return errorResponse("SERVICE_UNAVAILABLE", "No se pudo leer el pedido.", requestId, 503);
        }
      }
      if (action === undefined && request.method === "PATCH") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isPatchOrderRequest(body))
          return errorResponse("VALIDATION_ERROR", "El pedido no es valido.", requestId, 400);
        const result = await runOrderMutation(async () => {
          const idempotent = await withIdempotency(
            executor,
            clock,
            `orders:${id}:patch`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) =>
              new OrderRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              ).update(id, body, expectedRevision, identity.subject, requestId),
          );
          return idempotent.value;
        });
        return result;
      }
      if (action !== undefined && request.method === "POST") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (action === "status" && !isSetOrderStatusRequest(body))
          return errorResponse("VALIDATION_ERROR", "El estado no es valido.", requestId, 400);
        if (action === "cut-requested" && !isSetOrderCutRequestedRequest(body))
          return errorResponse(
            "VALIDATION_ERROR",
            "La solicitud de corte no es valida.",
            requestId,
            400,
          );
        return runOrderMutation(async () => {
          const idempotent = await withIdempotency(
            executor,
            clock,
            `orders:${id}:${action}`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) => {
              const transactionalRepository = new OrderRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              );
              return action === "status"
                ? transactionalRepository.setStatus(
                    id,
                    (body as { status: "pending" | "done" | "delivered" }).status,
                    expectedRevision,
                    identity.subject,
                    requestId,
                  )
                : transactionalRepository.setCutRequested(
                    id,
                    (body as { requested: boolean }).requested,
                    expectedRevision,
                    identity.subject,
                    requestId,
                  );
            },
          );
          return idempotent.value;
        });
      }
      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (
      url.pathname === PAYMENTS_ENDPOINT ||
      url.pathname === PAYMENT_METHODS_ENDPOINT ||
      url.pathname.startsWith(`${PAYMENTS_ENDPOINT}/`)
    ) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const clock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      const repository = new PaymentRepository(executor, clock);

      if (url.pathname === PAYMENT_METHODS_ENDPOINT) {
        if (request.method !== "GET") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        try {
          return json({ methods: await repository.listActiveMethods(), request_id: requestId });
        } catch (error) {
          return paymentErrorResponse(error, requestId);
        }
      }

      if (url.pathname === PAYMENTS_ENDPOINT) {
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const idempotencyKey = request.headers.get("Idempotency-Key");
        if (!isUuid(idempotencyKey)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        const input = withPaymentIdempotencyKey(body, idempotencyKey);
        if (!input) {
          return errorResponse("VALIDATION_ERROR", "El pago no es valido.", requestId, 400);
        }
        try {
          const payment = await repository.create(input, identity.subject, requestId);
          return json(
            { payment, request_id: requestId },
            { status: 201, headers: { ETag: `"${payment.revision}"` } },
          );
        } catch (error) {
          return paymentErrorResponse(error, requestId);
        }
      }

      if (!url.pathname.startsWith(PAYMENTS_BY_ORDER_PREFIX)) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }

      const segments = url.pathname.slice(PAYMENTS_BY_ORDER_PREFIX.length).split("/");
      if (segments.length < 1 || segments.length > 2) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const orderId = decodePathSegment(segments[0] ?? "");
      if (!orderId) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }
      const action = segments.length === 2 ? segments[1] : undefined;
      if (action !== undefined && action !== "balance") {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      if (request.method !== "GET") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      try {
        if (action === "balance") {
          return json({
            order_id: orderId,
            balance: await repository.getOrderBalance(orderId),
            request_id: requestId,
          });
        }
        return json({ payments: await repository.listByOrder(orderId), request_id: requestId });
      } catch (error) {
        return paymentErrorResponse(error, requestId);
      }
    }

    if (url.pathname === QUOTES_ENDPOINT || url.pathname.startsWith(`${QUOTES_ENDPOINT}/`)) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const clock = deps.turso?.clock ?? {
        nowIso: () => new Date().toISOString(),
        uuid: () => crypto.randomUUID(),
      };
      const repository = new QuoteRepository(executor, clock);

      if (url.pathname === QUOTES_ENDPOINT) {
        if (request.method === "GET") {
          try {
            return json({ quotes: await repository.list(), request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron listar las cotizaciones.",
              requestId,
              503,
            );
          }
        }
        if (request.method !== "POST") {
          return errorResponse(
            "METHOD_NOT_ALLOWED",
            "Metodo no permitido para esta ruta.",
            requestId,
            405,
          );
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateQuoteRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "La cotizacion no es valida.", requestId, 400);
        }
        try {
          const quote = await repository.create(body, identity.subject, requestId, key);
          return json(
            { quote, request_id: requestId },
            { status: 201, headers: { ETag: `"${quote.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof QuoteValidationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof RecordNotFoundError)
            return errorResponse(
              "NOT_FOUND",
              "La referencia solicitada no existe.",
              requestId,
              404,
            );
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la cotizacion.",
            requestId,
            503,
          );
        }
      }

      const segments = url.pathname.slice(QUOTES_ENDPOINT.length + 1).split("/");
      if (segments.length < 1 || segments.length > 2) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id)
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);

      const action = segments.length === 2 ? segments[1] : undefined;
      if (action !== undefined && action !== "close" && action !== "reopen") {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }

      if (action === undefined && request.method === "GET") {
        try {
          const quote = await repository.get(id);
          if (!quote)
            return errorResponse(
              "NOT_FOUND",
              "La cotizacion solicitada no existe.",
              requestId,
              404,
            );
          return json(
            { quote, request_id: requestId },
            { headers: { ETag: `"${quote.revision}"` } },
          );
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer la cotizacion.",
            requestId,
            503,
          );
        }
      }

      if (action === undefined && request.method === "PATCH") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isPatchQuoteRequest(body))
          return errorResponse("VALIDATION_ERROR", "La cotizacion no es valida.", requestId, 400);
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `quotes:${id}:patch`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) =>
              new QuoteRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              ).update(id, body, expectedRevision, identity.subject, requestId),
          );
          return json(
            { quote: result.value, request_id: requestId },
            { headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof RevisionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "La cotizacion cambio antes de guardar.",
              requestId,
              409,
            );
          if (error instanceof RecordNotFoundError)
            return errorResponse(
              "NOT_FOUND",
              "La cotizacion solicitada no existe.",
              requestId,
              404,
            );
          if (error instanceof QuoteTransitionError)
            return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
          if (error instanceof QuoteValidationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo actualizar la cotizacion.",
            requestId,
            503,
          );
        }
      }

      if (action !== undefined && request.method === "POST") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined)
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (action === "close" && !isCloseQuoteRequest(body))
          return errorResponse("VALIDATION_ERROR", "El cierre no es valido.", requestId, 400);
        if (
          action === "reopen" &&
          (!body || typeof body !== "object" || Object.keys(body).length !== 0)
        )
          return errorResponse(
            "VALIDATION_ERROR",
            "El cuerpo de reapertura debe estar vacio.",
            requestId,
            400,
          );
        try {
          const result = await withIdempotency(
            executor,
            clock,
            `quotes:${id}:${action}`,
            key,
            identity.subject,
            { id, revision: expectedRevision, body },
            (transaction) => {
              const transactionalRepository = new QuoteRepository(
                {
                  execute: transaction.execute.bind(transaction),
                  transaction: async (callback) => callback(transaction),
                },
                clock,
              );
              return action === "close"
                ? transactionalRepository.close(
                    id,
                    expectedRevision,
                    (body as { reason?: string | null }).reason ?? undefined,
                    identity.subject,
                    requestId,
                  )
                : transactionalRepository.reopen(id, expectedRevision, identity.subject, requestId);
            },
          );
          return json(
            { quote: result.value, request_id: requestId },
            { headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError)
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          if (error instanceof RevisionConflictError)
            return errorResponse(
              "REVISION_CONFLICT",
              "La cotizacion cambio antes de guardar.",
              requestId,
              409,
            );
          if (error instanceof RecordNotFoundError)
            return errorResponse(
              "NOT_FOUND",
              "La cotizacion solicitada no existe.",
              requestId,
              404,
            );
          if (error instanceof QuoteTransitionError)
            return errorResponse("INVALID_TRANSITION", error.message, requestId, 409);
          if (error instanceof QuoteValidationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          if (error instanceof QuoteCalculationError)
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo cambiar el estado de la cotizacion.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (
      url.pathname === CATEGORIES_ENDPOINT ||
      url.pathname.startsWith(`${CATEGORIES_ENDPOINT}/`)
    ) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new CategoryRepository(executor, deps.turso?.clock);

      if (url.pathname === CATEGORIES_ENDPOINT && request.method === "GET") {
        try {
          return json({ categories: await repository.list(), request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar las categorias.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CATEGORIES_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }
        if (!isCreateCategoryRequest(body)) {
          return errorResponse("VALIDATION_ERROR", "La categoria no es valida.", requestId, 400);
        }

        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "categories:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new CategoryRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          return json(
            { category: result.value, request_id: requestId },
            { status: 201, headers: { ETag: `"${result.value.revision}"` } },
          );
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (
            error instanceof CategorySlugConflictError ||
            error instanceof CategoryValidationError
          ) {
            return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar la categoria.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CATEGORIES_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(CATEGORIES_ENDPOINT.length + 1).split("/");
      if (segments.length !== 1) {
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      }
      const id = decodePathSegment(segments[0] ?? "");
      if (!id) {
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      }
      if (request.method !== "PATCH") {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
      if (expectedRevision === undefined) {
        return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
      }
      const key = request.headers.get("Idempotency-Key");
      if (!isUuid(key)) {
        return errorResponse(
          "VALIDATION_ERROR",
          "Falta una clave de idempotencia UUID.",
          requestId,
          400,
        );
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
      }
      if (!isPatchCategoryRequest(body)) {
        return errorResponse("VALIDATION_ERROR", "La categoria no es valida.", requestId, 400);
      }

      try {
        const result = await withIdempotency(
          executor,
          deps.turso?.clock ?? {
            nowIso: () => new Date().toISOString(),
            uuid: () => crypto.randomUUID(),
          },
          `categories:${id}:patch`,
          key,
          identity.subject,
          { id, revision: expectedRevision, body },
          (transaction) =>
            new CategoryRepository(transaction, deps.turso?.clock).update(
              id,
              body,
              expectedRevision,
              identity.subject,
              requestId,
            ),
        );
        return json(
          { category: result.value, request_id: requestId },
          { headers: { ETag: `"${result.value.revision}"` } },
        );
      } catch (error) {
        if (error instanceof IdempotencyConflictError) {
          return errorResponse(
            "IDEMPOTENCY_CONFLICT",
            "La clave de idempotencia no coincide.",
            requestId,
            409,
          );
        }
        if (error instanceof RevisionConflictError) {
          return errorResponse(
            "REVISION_CONFLICT",
            "La categoria cambio antes de guardar.",
            requestId,
            409,
          );
        }
        if (error instanceof RecordNotFoundError) {
          return errorResponse("NOT_FOUND", "La categoria solicitada no existe.", requestId, 404);
        }
        if (
          error instanceof CategorySlugConflictError ||
          error instanceof CategoryValidationError
        ) {
          return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
        }
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "No se pudo actualizar la categoria.",
          requestId,
          503,
        );
      }
    }

    if (url.pathname === CUSTOMERS_ENDPOINT || url.pathname.startsWith(`${CUSTOMERS_ENDPOINT}/`)) {
      const identity = await verifyAccessRequest(request, accessContext);
      if (!identity) {
        return errorResponse("UNAUTHORIZED", "Acceso no autorizado.", requestId, 401);
      }

      if (!executor) {
        return errorResponse(
          "SERVICE_UNAVAILABLE",
          "La base de datos no esta configurada.",
          requestId,
          503,
        );
      }

      const repository = new CustomerRepository(executor, deps.turso?.clock);
      const notes = new CustomerNoteRepository(executor, deps.turso?.clock);

      if (url.pathname === CUSTOMERS_ENDPOINT && request.method === "GET") {
        const query = parseCustomerListQuery(url.searchParams);
        if (!query)
          return errorResponse(
            "VALIDATION_ERROR",
            "Los parametros de consulta no son validos.",
            requestId,
            400,
          );
        try {
          const page = await repository.list(query);
          return json({ ...page, request_id: requestId });
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudieron listar los clientes.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CUSTOMERS_ENDPOINT && request.method === "POST") {
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return errorResponse("VALIDATION_ERROR", "El cuerpo no es JSON valido.", requestId, 400);
        }

        if (!isCreateCustomerRequest(body)) {
          return errorResponse(
            "VALIDATION_ERROR",
            "La solicitud no es un cliente valido.",
            requestId,
            400,
          );
        }

        try {
          const result = await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            "customers:create",
            key,
            identity.subject,
            body,
            (transaction) =>
              new CustomerRepository(transaction, deps.turso?.clock).create(
                body,
                identity.subject,
                requestId,
              ),
          );
          const headers = new Headers({ ETag: '"1"' });
          return json({ customer: result.value, request_id: requestId }, { status: 201, headers });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo guardar el cliente.",
            requestId,
            503,
          );
        }
      }

      if (url.pathname === CUSTOMERS_ENDPOINT) {
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      const segments = url.pathname.slice(CUSTOMERS_ENDPOINT.length + 1).split("/");
      const id = decodePathSegment(segments[0] ?? "");
      if (!id)
        return errorResponse("VALIDATION_ERROR", "El identificador no es valido.", requestId, 400);
      const isNotesPath = segments[1] === "notes";
      const hasNoteIdSegment = segments.length > 2 && segments[2] !== "";
      const noteId = hasNoteIdSegment ? decodePathSegment(segments[2] as string) : undefined;
      if (hasNoteIdSegment && !noteId) {
        return errorResponse(
          "VALIDATION_ERROR",
          "El identificador de nota no es valido.",
          requestId,
          400,
        );
      }

      if (isNotesPath) {
        let customer;
        try {
          customer = await repository.get(id);
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el cliente.",
            requestId,
            503,
          );
        }
        if (!customer)
          return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
        if (request.method === "GET" && segments.length === 2) {
          try {
            return json({ notes: await notes.list(id), request_id: requestId });
          } catch {
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudieron leer las notas.",
              requestId,
              503,
            );
          }
        }
        if (request.method === "POST" && segments.length === 2) {
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key))
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isCreateCustomerNoteRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "La nota no es valida.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              deps.turso?.clock ?? {
                nowIso: () => new Date().toISOString(),
                uuid: () => crypto.randomUUID(),
              },
              `customers:${id}:notes:create`,
              key,
              identity.subject,
              body,
              (transaction) =>
                new CustomerNoteRepository(transaction, deps.turso?.clock).create(
                  id,
                  body,
                  identity.subject,
                  requestId,
                ),
            );
            const headers = new Headers({ ETag: `"${result.value.revision}"` });
            return json({ note: result.value, request_id: requestId }, { status: 201, headers });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo guardar la nota.",
              requestId,
              503,
            );
          }
        }
        if (request.method === "PATCH" && segments.length === 3 && noteId) {
          const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
          if (expectedRevision === undefined) {
            return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
          }
          const key = request.headers.get("Idempotency-Key");
          if (!isUuid(key))
            return errorResponse(
              "VALIDATION_ERROR",
              "Falta una clave de idempotencia UUID.",
              requestId,
              400,
            );
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isPatchCustomerNoteRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "La nota no es valida.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              deps.turso?.clock ?? {
                nowIso: () => new Date().toISOString(),
                uuid: () => crypto.randomUUID(),
              },
              `customers:${id}:notes:${noteId}:patch`,
              key,
              identity.subject,
              { id: noteId, revision: expectedRevision, body },
              (transaction) =>
                new CustomerNoteRepository(transaction, deps.turso?.clock).update(
                  id,
                  noteId,
                  body,
                  expectedRevision,
                  identity.subject,
                  requestId,
                ),
            );
            const headers = new Headers({ ETag: `"${result.value.revision}"` });
            return json({ note: result.value, request_id: requestId }, { headers });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "La nota cambio antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "La nota solicitada no existe.", requestId, 404);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo actualizar la nota.",
              requestId,
              503,
            );
          }
        }
        return errorResponse(
          "METHOD_NOT_ALLOWED",
          "Metodo no permitido para esta ruta.",
          requestId,
          405,
        );
      }

      if (segments.length !== 1)
        return errorResponse("NOT_FOUND", "La ruta solicitada no existe.", requestId, 404);
      if (request.method === "GET") {
        try {
          const customer = await repository.get(id);
          if (!customer) {
            return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
          }

          return json(
            { customer, request_id: requestId },
            { headers: { ETag: `"${customer.revision}"` } },
          );
        } catch {
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo leer el cliente.",
            requestId,
            503,
          );
        }
      }

      if (request.method === "PATCH" || request.method === "DELETE") {
        const expectedRevision = parseIfMatch(request.headers.get("If-Match"));
        if (expectedRevision === undefined) {
          return errorResponse("PRECONDITION_REQUIRED", "Falta If-Match.", requestId, 428);
        }
        const key = request.headers.get("Idempotency-Key");
        if (!isUuid(key))
          return errorResponse(
            "VALIDATION_ERROR",
            "Falta una clave de idempotencia UUID.",
            requestId,
            400,
          );
        if (request.method === "PATCH") {
          let body: unknown;
          try {
            body = await request.json();
          } catch {
            return errorResponse(
              "VALIDATION_ERROR",
              "El cuerpo no es JSON valido.",
              requestId,
              400,
            );
          }
          if (!isPatchCustomerRequest(body)) {
            return errorResponse("VALIDATION_ERROR", "La solicitud no es valida.", requestId, 400);
          }
          try {
            const result = await withIdempotency(
              executor,
              deps.turso?.clock ?? {
                nowIso: () => new Date().toISOString(),
                uuid: () => crypto.randomUUID(),
              },
              `customers:${id}:patch`,
              key,
              identity.subject,
              { id, revision: expectedRevision, body },
              async (transaction) => {
                const current = await new CustomerRepository(transaction, deps.turso?.clock).get(
                  id,
                );
                if (!current) throw new RecordNotFoundError();
                const nextType =
                  body.document_type === undefined ? current.document_type : body.document_type;
                const nextNumber =
                  body.document_number === undefined
                    ? current.document_number
                    : body.document_number;
                if ((nextType === null) !== (nextNumber === null)) {
                  throw new ValidationError("Los datos del documento deben ir juntos.");
                }
                return new CustomerRepository(transaction, deps.turso?.clock).update(
                  id,
                  body,
                  expectedRevision,
                  identity.subject,
                  requestId,
                );
              },
            );
            const headers = new Headers({ ETag: `"${result.value.revision}"` });
            return json({ customer: result.value, request_id: requestId }, { headers });
          } catch (error) {
            if (error instanceof IdempotencyConflictError) {
              return errorResponse(
                "IDEMPOTENCY_CONFLICT",
                "La clave de idempotencia no coincide.",
                requestId,
                409,
              );
            }
            if (error instanceof RevisionConflictError) {
              return errorResponse(
                "REVISION_CONFLICT",
                "El cliente cambio antes de guardar.",
                requestId,
                409,
              );
            }
            if (error instanceof RecordNotFoundError) {
              return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
            }
            if (error instanceof ValidationError) {
              return errorResponse("VALIDATION_ERROR", error.message, requestId, 400);
            }
            return errorResponse(
              "SERVICE_UNAVAILABLE",
              "No se pudo actualizar el cliente.",
              requestId,
              503,
            );
          }
        }

        try {
          await withIdempotency(
            executor,
            deps.turso?.clock ?? {
              nowIso: () => new Date().toISOString(),
              uuid: () => crypto.randomUUID(),
            },
            `customers:${id}:archive`,
            key,
            identity.subject,
            { id, revision: expectedRevision },
            async (transaction) => {
              await new CustomerRepository(transaction, deps.turso?.clock).archive(
                id,
                expectedRevision,
                identity.subject,
                requestId,
              );
              return { archived: true };
            },
          );
          return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
        } catch (error) {
          if (error instanceof IdempotencyConflictError) {
            return errorResponse(
              "IDEMPOTENCY_CONFLICT",
              "La clave de idempotencia no coincide.",
              requestId,
              409,
            );
          }
          if (error instanceof RevisionConflictError) {
            return errorResponse(
              "REVISION_CONFLICT",
              "El cliente cambio antes de archivar.",
              requestId,
              409,
            );
          }
          if (error instanceof RecordNotFoundError) {
            return errorResponse("NOT_FOUND", "El cliente solicitado no existe.", requestId, 404);
          }
          return errorResponse(
            "SERVICE_UNAVAILABLE",
            "No se pudo archivar el cliente.",
            requestId,
            503,
          );
        }
      }

      return errorResponse(
        "METHOD_NOT_ALLOWED",
        "Metodo no permitido para esta ruta.",
        requestId,
        405,
      );
    }

    if (url.pathname.startsWith("/api/")) {
      return json(
        {
          error: {
            code: "NOT_FOUND",
            message: "La ruta solicitada no existe.",
            request_id: requestId,
          },
        },
        { status: 404 },
      );
    }

    return new Response("Not Found", { status: 404 });
  };
}

const handleRequest = createWorkerRequestHandler();

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<Env>;
