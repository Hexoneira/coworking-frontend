export type AllowedMethod = "GET" | "POST" | "PATCH" | "DELETE";

const METHODS_BY_PATH = {
  "/auth/login": ["POST"], "/auth/session": ["GET"], "/auth/logout": ["POST"], "/auth/logout-all": ["POST"],
  "/auth/change-password": ["POST"], "/users/me": ["GET", "PATCH"], "/users/me/loans": ["GET"], "/users/me/reservations": ["GET"],
  "/users/me/invitations": ["GET"], "/users/me/incidents": ["GET"], "/users/me/access-credential": ["POST"], "/users/me/access-events": ["GET"],
  "/users": ["GET", "POST"], "/users/{userId}": ["GET", "PATCH", "DELETE"], "/users/{userId}/details": ["GET"], "/users/{userId}/deactivate": ["POST"], "/users/{userId}/reactivate": ["POST"],
  "/users/{userId}/password-reset": ["POST"], "/groups": ["GET", "POST"], "/groups/{groupId}": ["GET", "PATCH"], "/groups/{groupId}/administrators": ["GET"],
  "/groups/{groupId}/memberships": ["GET", "POST"], "/groups/{groupId}/memberships/{userId}": ["GET", "PATCH"],
  "/groups/{groupId}/memberships/{userId}/history": ["GET"], "/groups/{groupId}/objects": ["POST"], "/groups/{groupId}/reports/external-loans": ["GET"],
  "/spaces": ["GET", "POST"], "/spaces/{spaceId}": ["GET", "PATCH"], "/spaces/availability": ["GET"], "/address/catalogs": ["GET"], "/reservations": ["GET", "POST"],
  "/reservations/{reservationId}": ["GET"], "/reservations/{reservationId}/review": ["POST"], "/reservations/{reservationId}/cancel": ["POST"],
  "/categories": ["GET", "POST"], "/categories/{categoryId}": ["PATCH"], "/objects": ["GET"], "/objects/{objectId}": ["GET", "PATCH"],
  "/objects/{objectId}/status": ["POST"], "/objects/{objectId}/history": ["GET"], "/loans": ["GET", "POST"], "/loans/{loanId}": ["GET"],
  "/loans/{loanId}/return": ["POST"], "/loans/{loanId}/cancel": ["POST"], "/invitations": ["GET", "POST"], "/invitations/{invitationId}": ["GET"],
  "/invitations/{invitationId}/cancel": ["POST"], "/invitations/{invitationId}/renew": ["POST"], "/invitations/{invitationId}/rotate-pass": ["POST"],
  "/guest-pass": ["GET"], "/guest-pass/access-credential": ["POST"], "/access-events/scan": ["POST"], "/access-events/manual": ["POST"],
  "/access-events/current": ["GET"], "/access-events": ["GET"], "/incidents": ["GET", "POST"], "/incidents/{incidentId}": ["GET"],
  "/incidents/{incidentId}/activate": ["POST"], "/incidents/{incidentId}/settle": ["POST"], "/incidents/{incidentId}/annul": ["POST"],
  "/reports/guest-entries": ["GET"], "/reports/reservation-conflicts": ["GET"], "/reports/presence": ["GET"],
  "/reports/group-utilization": ["GET"], "/views/active-visits": ["GET"], "/views/active-incidents": ["GET"],
  "/alerts/groups-without-members": ["GET"], "/alerts/users-without-group": ["GET"], "/alerts/inactive-users": ["GET"],
  "/db/set-role": ["POST"], "/test/transction-fail/{table}/{id}": ["POST"], "/health/live": ["GET"], "/health/ready": ["GET"],
} as const satisfies Record<string, readonly AllowedMethod[]>;

export type AllowedAuthPath = keyof typeof METHODS_BY_PATH;

export interface RouteParams {
  userId?: string;
  groupId?: string;
  spaceId?: string;
  reservationId?: string;
  categoryId?: string;
  objectId?: string;
  loanId?: string;
  invitationId?: string;
  incidentId?: string;
  table?: string;
  id?: string;
}

export type RouteMatchSuccess = {
  ok: true;
  path: AllowedAuthPath;
  method: AllowedMethod;
  params: RouteParams;
};

export type RouteMatchResult =
  | RouteMatchSuccess
  | { ok: false; reason: "BAD_PATH" }
  | { ok: false; reason: "NOT_FOUND" }
  | { ok: false; reason: "METHOD_NOT_ALLOWED"; allowedMethods: readonly AllowedMethod[] };

const ROUTE_PATHS = Object.keys(METHODS_BY_PATH) as AllowedAuthPath[];

function matchMethod(
  path: AllowedAuthPath,
  method: string,
  params: RouteParams,
): RouteMatchResult {
  const allowedMethods: readonly AllowedMethod[] = METHODS_BY_PATH[path];
  const upperMethod = method.toUpperCase();

  if (!allowedMethods.includes(upperMethod as AllowedMethod)) {
    return { ok: false, reason: "METHOD_NOT_ALLOWED", allowedMethods };
  }

  return { ok: true, path, method: upperMethod as AllowedMethod, params };
}

function matchDynamicRoute(
  decodedSegments: readonly string[],
  method: string,
): RouteMatchResult | null {
  for (const path of ROUTE_PATHS) {
    const templateSegments = path.split("/").filter(Boolean);
    if (templateSegments.length !== decodedSegments.length) continue;
    const params: RouteParams = {};
    let matches = true;

    for (const [index, templateSegment] of templateSegments.entries()) {
      const parameter = /^\{([^}]+)\}$/.exec(templateSegment);
      if (parameter) {
        params[parameter[1] as keyof RouteParams] = decodedSegments[index];
      } else if (templateSegment !== decodedSegments[index]) {
        matches = false;
        break;
      }
    }

    if (matches) return matchMethod(path, method, params);
  }
  return null;
}

export function matchAllowedAuthRoute(
  rawSegments: readonly string[] | undefined,
  method: string,
): RouteMatchResult {
  if (!rawSegments || rawSegments.length === 0) {
    return { ok: false, reason: "NOT_FOUND" };
  }

  const decodedSegments: string[] = [];
  for (const segment of rawSegments) {
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      return { ok: false, reason: "BAD_PATH" };
    }

    if (
      !decoded ||
      decoded === "." ||
      decoded === ".." ||
      decoded.includes("/") ||
      decoded.includes("\\") ||
      /[\u0000-\u001f\u007f]/.test(decoded)
    ) {
      return { ok: false, reason: "BAD_PATH" };
    }

    decodedSegments.push(decoded);
  }

  const normalizedPath = `/${decodedSegments.join("/")}`;
  if (Object.hasOwn(METHODS_BY_PATH, normalizedPath)) {
    return matchMethod(normalizedPath as AllowedAuthPath, method, {});
  }

  return matchDynamicRoute(decodedSegments, method) ?? { ok: false, reason: "NOT_FOUND" };
}

export function resolveRoutePath(route: Pick<RouteMatchSuccess, "path" | "params">): string {
  return route.path.replace(/\{([^}]+)\}/g, (_match, key: string) => {
    const value = route.params[key as keyof RouteParams];
    if (!value) throw new Error(`Falta el parámetro ${key} para ${route.path}`);
    return encodeURIComponent(value);
  });
}
