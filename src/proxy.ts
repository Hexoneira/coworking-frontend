import { NextResponse, type NextRequest } from "next/server";
import { resolveProxyRedirect } from "@/features/auth/navigation";

export default function proxy(request: NextRequest): NextResponse {
  const destination = resolveProxyRedirect(
    request.nextUrl.pathname,
    request.cookies.has("cud_session"),
    request.nextUrl.search,
  );

  if (destination) {
    return NextResponse.redirect(new URL(destination, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|brand|favicon.ico).*)"],
};
