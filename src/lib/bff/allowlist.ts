export type AllowedMethod = "GET" | "POST" | "PATCH";

export type AllowedAuthPath =
  | "/auth/login"
  | "/auth/session"
  | "/auth/logout"
  | "/auth/logout-all"
  | "/auth/change-password"
  | "/users"
  | "/users/{userId}"
  | "/groups"
  | "/groups/{groupId}"
  | "/groups/{groupId}/administrators"
  | "/groups/{groupId}/memberships"
  | "/groups/{groupId}/memberships/{userId}"
  | "/groups/{groupId}/memberships/{userId}/history";

export interface RouteParams {
  userId?: string;
  groupId?: string;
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

const METHODS_BY_PATH: Record<AllowedAuthPath, readonly AllowedMethod[]> = {
  "/auth/login": ["POST"],
  "/auth/session": ["GET"],
  "/auth/logout": ["POST"],
  "/auth/logout-all": ["POST"],
  "/auth/change-password": ["POST"],
  "/users": ["GET", "POST"],
  "/users/{userId}": ["GET", "PATCH"],
  "/groups": ["GET", "POST"],
  "/groups/{groupId}": ["GET", "PATCH"],
  "/groups/{groupId}/administrators": ["GET"],
  "/groups/{groupId}/memberships": ["GET", "POST"],
  "/groups/{groupId}/memberships/{userId}": ["GET", "PATCH"],
  "/groups/{groupId}/memberships/{userId}/history": ["GET"],
};

function matchMethod(
  path: AllowedAuthPath,
  method: string,
  params: RouteParams,
): RouteMatchResult {
  const allowedMethods = METHODS_BY_PATH[path];
  const upperMethod = method.toUpperCase();

  if (!allowedMethods.includes(upperMethod as AllowedMethod)) {
    return { ok: false, reason: "METHOD_NOT_ALLOWED", allowedMethods };
  }

  return { ok: true, path, method: upperMethod as AllowedMethod, params };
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

  const normalizedPath = `/${decodedSegments.join("/")}` as AllowedAuthPath;

  if (Object.hasOwn(METHODS_BY_PATH, normalizedPath)) {
    return matchMethod(normalizedPath, method, {});
  }

  const [root, groupId, resource, userId, subresource] = decodedSegments;

  if (root === "users" && decodedSegments.length === 2) {
    return matchMethod("/users/{userId}", method, { userId: groupId });
  }

  if (root !== "groups" || !groupId) {
    return { ok: false, reason: "NOT_FOUND" };
  }

  if (decodedSegments.length === 2) {
    return matchMethod("/groups/{groupId}", method, { groupId });
  }

  if (decodedSegments.length === 3 && resource === "administrators") {
    return matchMethod("/groups/{groupId}/administrators", method, { groupId });
  }

  if (decodedSegments.length === 3 && resource === "memberships") {
    return matchMethod("/groups/{groupId}/memberships", method, { groupId });
  }

  if (decodedSegments.length === 4 && resource === "memberships") {
    return matchMethod("/groups/{groupId}/memberships/{userId}", method, {
      groupId,
      userId,
    });
  }

  if (decodedSegments.length === 5 && resource === "memberships" && subresource === "history") {
    return matchMethod("/groups/{groupId}/memberships/{userId}/history", method, {
      groupId,
      userId,
    });
  }

  return { ok: false, reason: "NOT_FOUND" };
}

export function resolveRoutePath(route: Pick<RouteMatchSuccess, "path" | "params">): string {
  return route.path
    .replace("{groupId}", encodeURIComponent(route.params.groupId ?? ""))
    .replace("{userId}", encodeURIComponent(route.params.userId ?? ""));
}
