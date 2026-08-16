import {
  CONTROL_ENDPOINT,
  CONTROL_SETTINGS_ENDPOINT,
  CUSTOMERS_ENDPOINT,
  HEALTH_ENDPOINT,
  SESSION_ENDPOINT,
  isControlSettingsWriteRequest,
  isCreateCustomerRequest,
} from "@publiex/api-contract";
import type {
  ApiErrorBody,
  ControlSettingsResponse,
  ControlResponse,
  CustomerListResponse,
  CustomerResponse,
  HealthResponse,
  SessionResponse,
} from "@publiex/api-contract";

import { verifyAccessRequest } from "./access-auth";
import type { AccessAuthContext } from "./access-auth";
import { CustomerRepository } from "./customer-repository";
import { RevisionConflictError, SettingsRepository, TursoUnavailableError } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";
import { createTursoExecutor } from "./turso-executor";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
} as const;

function json(
  body:
    | HealthResponse
    | SessionResponse
    | ControlResponse
    | ControlSettingsResponse
    | CustomerListResponse
    | CustomerResponse
    | ApiErrorBody,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(JSON_HEADERS)) headers.set(name, value);

  return Response.json(body, { ...init, headers });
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

    if (url.pathname === CUSTOMERS_ENDPOINT || url.pathname.startsWith(`${CUSTOMERS_ENDPOINT}/`)) {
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

      const repository = new CustomerRepository(executor, deps.turso?.clock);

      if (url.pathname === CUSTOMERS_ENDPOINT && request.method === "GET") {
        try {
          const customers = await repository.list();
          return json({ customers, request_id: requestId });
        } catch {
          return json(
            {
              error: {
                code: "SERVICE_UNAVAILABLE",
                message: "No se pudieron listar los clientes.",
                request_id: requestId,
              },
            },
            { status: 503 },
          );
        }
      }

      if (url.pathname === CUSTOMERS_ENDPOINT && request.method === "POST") {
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

        if (!isCreateCustomerRequest(body)) {
          return json(
            {
              error: {
                code: "INTERNAL",
                message: "La solicitud no es un cliente valido.",
                request_id: requestId,
              },
            },
            { status: 400 },
          );
        }

        try {
          const customer = await repository.create(body, identity.subject, requestId);
          return json({ customer, request_id: requestId }, { status: 201 });
        } catch {
          return json(
            {
              error: {
                code: "SERVICE_UNAVAILABLE",
                message: "No se pudo guardar el cliente.",
                request_id: requestId,
              },
            },
            { status: 503 },
          );
        }
      }

      if (request.method === "GET") {
        const id = decodeURIComponent(url.pathname.slice(CUSTOMERS_ENDPOINT.length + 1));
        try {
          const customer = await repository.get(id);
          if (!customer) {
            return json(
              {
                error: {
                  code: "NOT_FOUND",
                  message: "El cliente solicitado no existe.",
                  request_id: requestId,
                },
              },
              { status: 404 },
            );
          }

          return json({ customer, request_id: requestId });
        } catch {
          return json(
            {
              error: {
                code: "SERVICE_UNAVAILABLE",
                message: "No se pudo leer el cliente.",
                request_id: requestId,
              },
            },
            { status: 503 },
          );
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
