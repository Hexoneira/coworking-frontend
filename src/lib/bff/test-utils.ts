import { handleAuthBffRequest } from "./auth-handler";
import { resetAuthMockSessions } from "./auth-mock";
import { resetMockIdempotency } from "./mock-idempotency";
import type { AllowedAuthPath, AllowedMethod, RouteParams } from "./allowlist";

export const MOCK_ENV = {
  NODE_ENV: "test",
  API_MODE: "mock",
} as unknown as NodeJS.ProcessEnv;

export interface MockTestSession {
  cookie: string;
  csrf: string;
}

const loginPasswords = new Map<string, string>();
const IDEMPOTENT_POST_PATHS = new Set<AllowedAuthPath>([
  "/users",
  "/groups",
  "/groups/{groupId}/objects",
  "/groups/{groupId}/memberships",
  "/categories",
  "/spaces",
  "/reservations",
  "/loans",
  "/loans/{loanId}/return",
  "/loans/{loanId}/cancel",
  "/invitations",
  "/incidents",
  "/access-events/scan",
  "/access-events/manual",
]);

function cookieHeaderFrom(response: Response): string {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export async function loginMockUser(documentNumber: string, password: string): Promise<MockTestSession> {
  const effectivePassword = loginPasswords.get(documentNumber) ?? password;
  const response = await handleAuthBffRequest(
    new Request("http://localhost:3000/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentNumber, password: effectivePassword }),
    }),
    ["auth", "login"],
    { env: MOCK_ENV },
  );
  if (response.status !== 200) throw new Error(`Login failed: ${await response.text()}`);
  const payload = await response.json() as { csrfToken: string; requiresPasswordChange: boolean };
  const cookie = cookieHeaderFrom(response);
  if (payload.requiresPasswordChange) {
    const newPassword = crypto.randomUUID();
    const changeResponse = await handleAuthBffRequest(
      new Request("http://localhost:3000/api/v1/auth/change-password", {
        method: "POST",
        headers: {
          Cookie: cookie,
          "X-CSRF-Token": payload.csrfToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          currentPassword: effectivePassword,
          newPassword,
        }),
      }),
      ["auth", "change-password"],
      { env: MOCK_ENV },
    );
    if (changeResponse.status !== 204) throw new Error(`Password change failed: ${await changeResponse.text()}`);
    loginPasswords.set(documentNumber, newPassword);
  }
  return { cookie, csrf: payload.csrfToken };
}

export function createTestRequest(
  path: AllowedAuthPath,
  method: AllowedMethod,
  params: RouteParams,
  session: MockTestSession,
  body?: unknown,
  query?: Record<string, string>,
  idempotencyKey?: string,
  bearerToken?: string,
): Request {
  let effectiveKey = idempotencyKey;
  if (method === "POST" && IDEMPOTENT_POST_PATHS.has(path) && effectiveKey === undefined) {
    effectiveKey = crypto.randomUUID();
  }
  const url = new URL(`http://localhost:3000/api/v1${path}`);
  for (const [key, value] of Object.entries(query ?? {})) url.searchParams.set(key, value);
  const headers: Record<string, string> = {
    Cookie: session.cookie,
    "Content-Type": "application/json",
  };
  if (method !== "GET") headers["X-CSRF-Token"] = session.csrf;
  if (effectiveKey) headers["Idempotency-Key"] = effectiveKey;
  if (bearerToken) headers.Authorization = `Bearer ${bearerToken}`;
  return new Request(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function resetMockTestAuth(): void {
  loginPasswords.clear();
  resetAuthMockSessions();
  resetMockIdempotency();
}
