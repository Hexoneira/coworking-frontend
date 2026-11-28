import type { Problem } from "@/lib/api/problem";

export function problemJsonResponse(
  problem: Problem,
  init?: { headers?: HeadersInit },
): Response {
  const headers = new Headers(init?.headers);
  headers.set("Content-Type", "application/problem+json; charset=utf-8");
  headers.set("Cache-Control", "no-store");
  headers.set("X-Request-Id", problem.requestId);

  return new Response(JSON.stringify(problem), {
    status: problem.status,
    headers,
  });
}

export function createProblem(params: {
  status: number;
  code: string;
  title: string;
  detail: string;
  instance: string;
  requestId: string;
  typeSlug?: string;
  errors?: Problem["errors"];
}): Problem {
  return {
    type: `https://coworking-ud.local/errors/${params.typeSlug ?? params.code.toLowerCase().replaceAll("_", "-")}`,
    title: params.title,
    status: params.status,
    detail: params.detail,
    instance: params.instance,
    code: params.code,
    requestId: params.requestId,
    errors: params.errors ?? [],
  };
}
