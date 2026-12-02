import { describe, expect, it } from "vitest";
import { handleHealthMock } from "./health-mock";

describe("health mock", () => {
  it("expone live y ready sin sesión", async () => {
    const live = handleHealthMock({
      route: { path: "/health/live", method: "GET", params: {} },
      requestId: "req_live",
    });
    const ready = handleHealthMock({
      route: { path: "/health/ready", method: "GET", params: {} },
      requestId: "req_ready",
    });

    expect(live.status).toBe(200);
    expect(ready.status).toBe(200);
    expect((await ready.json()).checks.database.status).toBe("up");
  });
});
