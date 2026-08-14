import { CONTROL_ENDPOINT, HEALTH_ENDPOINT, SESSION_ENDPOINT } from "@publiex/api-contract";
import type {
  ApiErrorBody,
  ControlResponse,
  HealthResponse,
  SessionResponse,
} from "@publiex/api-contract";

import { verifyAccessRequest } from "./access-auth";
import type { AccessAuthContext } from "./access-auth";

const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
} as const;

function json(
  body: HealthResponse | SessionResponse | ControlResponse | ApiErrorBody,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(JSON_HEADERS)) headers.set(name, value);

  return Response.json(body, { ...init, headers });
}

export interface WorkerDeps {
  readonly version?: string;
  readonly accessAuth?: Omit<AccessAuthContext, "accessTeamDomain" | "accessAud">;
}

export interface AccessEnv {
  readonly ACCESS_TEAM_DOMAIN?: string;
  readonly ACCESS_AUD?: string;
}

export function createWorkerRequestHandler(deps: WorkerDeps = {}) {
  const version = deps.version ?? "0.0.0";

  return async function handleRequest(request: Request, env: AccessEnv = {}): Promise<Response> {
    const requestId = crypto.randomUUID();
    const url = new URL(request.url);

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
