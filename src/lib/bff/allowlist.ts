export type AllowedMethod = "GET" | "POST";

export type AllowedAuthPath =
  | "/auth/login"
  | "/auth/session"
  | "/auth/logout"
  | "/auth/logout-all"
  | "/auth/change-password";

const AUTH_ALLOWLIST: Record<AllowedAuthPath, readonly AllowedMethod[]> = {
  "/auth/login": ["POST"],
  "/auth/session": ["GET"],
  "/auth/logout": ["POST"],
  "/auth/logout-all": ["POST"],
  "/auth/change-password": ["POST"],
};

export type RouteMatchResult =
  | { ok: true; path: AllowedAuthPath; method: AllowedMethod }
  | { ok: false; reason: "BAD_PATH" }
  | { ok: false; reason: "NOT_FOUND" }
  | { ok: false; reason: "METHOD_NOT_ALLOWED"; allowedMethods: readonly AllowedMethod[] };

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

  if (!Object.prototype.hasOwnProperty.call(AUTH_ALLOWLIST, normalizedPath)) {
    return { ok: false, reason: "NOT_FOUND" };
  }

  const allowedPath = normalizedPath as AllowedAuthPath;
  const allowedMethods = AUTH_ALLOWLIST[allowedPath];
  const upperMethod = method.toUpperCase();

  if (!allowedMethods.includes(upperMethod as AllowedMethod)) {
    return {
      ok: false,
      reason: "METHOD_NOT_ALLOWED",
      allowedMethods,
    };
  }

  return {
    ok: true,
    path: allowedPath,
    method: upperMethod as AllowedMethod,
  };
}
