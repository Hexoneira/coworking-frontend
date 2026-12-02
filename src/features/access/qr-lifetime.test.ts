import { describe, expect, it } from "vitest";
import {
  getQrSecondsRemaining,
  QR_CREDENTIAL_LIFETIME_SECONDS,
} from "./qr-lifetime";

describe("QR credential lifetime", () => {
  it("counts down from the server expiry and clamps to the supported lifetime", () => {
    const now = Date.parse("2026-12-02T10:00:00Z");

    expect(
      getQrSecondsRemaining("2026-12-02T10:01:00Z", now),
    ).toBe(QR_CREDENTIAL_LIFETIME_SECONDS);
    expect(
      getQrSecondsRemaining("2026-12-02T10:00:00.001Z", now),
    ).toBe(1);
  });

  it("returns zero for expired or invalid credentials", () => {
    const now = Date.parse("2026-12-02T10:00:00Z");

    expect(getQrSecondsRemaining("2026-12-02T09:59:59Z", now)).toBe(0);
    expect(getQrSecondsRemaining("invalid-date", now)).toBe(0);
  });
});
