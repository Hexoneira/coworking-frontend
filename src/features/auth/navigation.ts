const PUBLIC_PATHS = new Set(["/", "/login", "/pase/invitado"]);

export function getSafeReturnUrl(rawUrl?: string | null): string {
  if (!rawUrl || rawUrl === "/login" || rawUrl === "/cambiar-clave") {
    return "/";
  }

  if (
    !rawUrl.startsWith("/") ||
    rawUrl.startsWith("//") ||
    rawUrl.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(rawUrl)
  ) {
    return "/";
  }

  try {
    const parsed = new URL(rawUrl, "http://coworking.local");
    if (parsed.origin !== "http://coworking.local") {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export function getPostLoginPath(
  requiresPasswordChange: boolean,
  returnUrl?: string | null,
): string {
  return requiresPasswordChange ? "/cambiar-clave" : getSafeReturnUrl(returnUrl);
}

export function resolveProxyRedirect(
  pathname: string,
  hasSessionCookie: boolean,
  search = "",
): string | null {
  if (pathname === "/login" && hasSessionCookie) {
    return "/";
  }

  if (PUBLIC_PATHS.has(pathname) || pathname.startsWith("/pase/invitado/")) {
    return null;
  }

  if (!hasSessionCookie) {
    const returnUrl = `${pathname}${search}`;
    return `/login?returnUrl=${encodeURIComponent(returnUrl)}`;
  }

  return null;
}
