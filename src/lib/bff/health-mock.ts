import type { MockRoute } from "./mock-utils";
import { jsonNoStore } from "./mock-utils";

export function handleHealthMock(params: {
  route: MockRoute;
  requestId: string;
}): Response {
  const { route, requestId } = params;
  return jsonNoStore(
    route.path === "/health/ready"
      ? {
          status: "ok",
          checks: {
            database: { status: "up" },
            sessionStore: { status: "up" },
          },
        }
      : { status: "ok" },
    200,
    requestId,
  );
}
