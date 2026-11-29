import { apiClient, createApiClient } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";

export type AuthApiClient = ReturnType<typeof createApiClient>;
export type AuthSession = components["schemas"]["SessionResponse"];

export async function login(
  credentials: components["schemas"]["LoginRequest"],
  client: AuthApiClient = apiClient,
): Promise<AuthSession> {
  return client.post("/auth/login", { body: credentials });
}

export async function getSession(
  client: AuthApiClient = apiClient,
): Promise<AuthSession> {
  return client.get("/auth/session");
}

export async function changePassword(
  payload: components["schemas"]["ChangePasswordRequest"],
  client: AuthApiClient = apiClient,
): Promise<void> {
  await client.post("/auth/change-password", { body: payload });
}

export async function logout(client: AuthApiClient = apiClient): Promise<void> {
  try {
    await client.post("/auth/logout");
  } finally {
    client.clearSessionState();
  }
}

export async function logoutAll(
  password: string,
  client: AuthApiClient = apiClient,
): Promise<void> {
  try {
    await client.post("/auth/logout-all", { body: { password } });
  } finally {
    client.clearSessionState();
  }
}
