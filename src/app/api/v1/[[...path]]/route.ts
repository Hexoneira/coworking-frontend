import type { NextRequest } from "next/server";
import { handleAuthBffRequest } from "@/lib/bff/auth-handler";

async function dispatch(
  request: NextRequest,
  context: RouteContext<"/api/v1/[[...path]]">,
): Promise<Response> {
  const { path } = await context.params;
  return handleAuthBffRequest(request, path);
}

export const GET = dispatch;
export const POST = dispatch;
export const PUT = dispatch;
export const PATCH = dispatch;
export const DELETE = dispatch;
export const HEAD = dispatch;
export const OPTIONS = dispatch;
