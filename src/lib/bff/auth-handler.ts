import { matchAllowedAuthRoute } from "./allowlist";
import { BffConfigError, getRuntimeApiConfig } from "./config";
import { createProblem, problemJsonResponse } from "./problem-response";
import { forwardAuthToUpstream } from "./proxy-forward";

export interface AuthBffDependencies {
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
}

function resolveRequestId(request: Request): string {
  const incoming = request.headers.get("x-request-id")?.trim();
  if (incoming && /^[a-zA-Z0-9._-]{8,128}$/.test(incoming)) {
    return incoming;
  }
  return `req_${crypto.randomUUID()}`;
}

export async function handleAuthBffRequest(
  request: Request,
  pathSegments: readonly string[] | undefined,
  deps: AuthBffDependencies = {},
): Promise<Response> {
  const env = deps.env ?? process.env;
  const requestId = resolveRequestId(request);
  const rawPath = pathSegments?.length ? `/${pathSegments.join("/")}` : "";
  const rawInstance = `/api/v1${rawPath}`;

  const routeMatch = matchAllowedAuthRoute(pathSegments, request.method);
  if (!routeMatch.ok) {
    if (routeMatch.reason === "BAD_PATH") {
      return problemJsonResponse(
        createProblem({
          status: 400,
          code: "INVALID_PATH",
          title: "Ruta inválida",
          detail: "La ruta solicitada contiene segmentos inválidos.",
          instance: rawInstance,
          requestId,
        }),
      );
    }

    if (routeMatch.reason === "METHOD_NOT_ALLOWED") {
      return problemJsonResponse(
        createProblem({
          status: 405,
          code: "METHOD_NOT_ALLOWED",
          title: "Método no permitido",
          detail: `El método ${request.method.toUpperCase()} no está permitido en esta ruta.`,
          instance: rawInstance,
          requestId,
        }),
        {
          headers: {
            Allow: routeMatch.allowedMethods.join(", "),
          },
        },
      );
    }

    return problemJsonResponse(
      createProblem({
        status: 404,
        code: "NOT_FOUND",
        title: "Recurso no encontrado",
        detail: "El endpoint solicitado no está habilitado en el BFF.",
        instance: rawInstance,
        requestId,
      }),
    );
  }

  let config;
  try {
    config = getRuntimeApiConfig(env);
  } catch (error) {
    const detail =
      error instanceof BffConfigError
        ? error.message
        : "Configuración de API inválida.";
    return problemJsonResponse(
      createProblem({
        status: 503,
        code: "BFF_CONFIGURATION_ERROR",
        title: "Configuración de BFF incompleta",
        detail,
        instance: `/api/v1${routeMatch.path}`,
        requestId,
      }),
    );
  }

  if (config.mode === "mock") {
    if (env.NODE_ENV === "production") {
      return problemJsonResponse(
        createProblem({
          status: 503,
          code: "BFF_CONFIGURATION_ERROR",
          title: "Modo mock prohibido en producción",
          detail: "En producción API_MODE debe ser proxy.",
          instance: `/api/v1${routeMatch.path}`,
          requestId,
        }),
      );
    }

    if (routeMatch.path.startsWith("/health/")) {
      const { handleHealthMock } = await import("./health-mock");
      return handleHealthMock({
        route: { path: routeMatch.path, method: routeMatch.method, params: routeMatch.params },
        requestId,
      });
    }

    if (routeMatch.path.startsWith("/users") || routeMatch.path.startsWith("/groups")) {
      const { handleGroupMock } = await import("./group-mock");
      return handleGroupMock({
        request,
        route: {
          path: routeMatch.path,
          method: routeMatch.method,
          params: routeMatch.params,
        },
        requestId,
      });
    }

    if (
      routeMatch.path.startsWith("/categories") ||
      routeMatch.path.startsWith("/objects") ||
      routeMatch.path.startsWith("/loans") ||
      routeMatch.path === "/users/me/loans"
    ) {
      const { handleInventoryMock } = await import("./inventory-mock");
      return handleInventoryMock({
        request,
        route: {
          path: routeMatch.path,
          method: routeMatch.method,
          params: routeMatch.params,
        },
        requestId,
      });
    }

    if (routeMatch.path.startsWith("/spaces/availability") || routeMatch.path.startsWith("/reservations") || routeMatch.path.startsWith("/users/me/reservations")) {
      const { handleReservationMock } = await import("./reservation-mock");
      return handleReservationMock({
        request,
        route: {
          path: routeMatch.path,
          method: routeMatch.method,
          params: routeMatch.params,
        },
        requestId,
      });
    }

    if (routeMatch.path.startsWith("/auth/")) {
      const { handleAuthMock } = await import("./auth-mock");
      return handleAuthMock({
        request,
        route: { path: routeMatch.path, method: routeMatch.method, params: routeMatch.params },
        requestId,
      });
    }

    if (
      routeMatch.path.startsWith("/incidents") ||
      routeMatch.path === "/users/me/incidents"
    ) {
      const { handleIncidentMock } = await import("./incident-mock");
      return handleIncidentMock({
        request,
        route: {
          path: routeMatch.path,
          method: routeMatch.method,
          params: routeMatch.params,
        },
        requestId,
      });
    }

    if (
      routeMatch.path.startsWith("/invitations") ||
      routeMatch.path.startsWith("/guest-pass") ||
      routeMatch.path.startsWith("/access-events") ||
      routeMatch.path === "/users/me/access-credential" ||
      routeMatch.path === "/users/me/access-events" ||
      routeMatch.path === "/users/me/invitations"
    ) {
      const { handleAccessMock } = await import("./access-mock");
      return handleAccessMock({
        request,
        route: {
          path: routeMatch.path,
          method: routeMatch.method,
          params: routeMatch.params,
        },
        requestId,
      });
    }

    return problemJsonResponse(
      createProblem({
        status: 404,
        code: "NOT_FOUND",
        title: "Recurso no encontrado",
        detail: "El endpoint mock todavía no está habilitado.",
        instance: `/api/v1${routeMatch.path}`,
        requestId,
      }),
    );
  }

  return forwardAuthToUpstream({
    request,
    route: { path: routeMatch.path, method: routeMatch.method, params: routeMatch.params },
    config,
    requestId,
    fetchImpl: deps.fetchImpl,
  });
}