import type { components } from "@/lib/api/schema";
import type { AllowedAuthPath, AllowedMethod } from "./allowlist";
import { createProblem, problemJsonResponse } from "./problem-response";

type LoginRequest = components["schemas"]["LoginRequest"];
type LoginResponse = components["schemas"]["LoginResponse"];
type SessionResponse = components["schemas"]["SessionResponse"];
type ChangePasswordRequest = components["schemas"]["ChangePasswordRequest"];
type LogoutAllRequest = components["schemas"]["LogoutAllRequest"];

const SESSION_COOKIE = "cud_session";
const CSRF_COOKIE = "cud_csrf";

interface MockSession {
  user: SessionResponse["user"];
  memberships: SessionResponse["memberships"];
  requiresPasswordChange: boolean;
  csrfToken: string;
  password: string;
}

const DEMO_USERS: Record<
  string,
  {
    requiresPasswordChange: boolean;
    user: SessionResponse["user"];
    memberships: SessionResponse["memberships"];
  }
> = {
  "20232020172": {
    requiresPasswordChange: false,
    user: {
      id: "U001",
      documentNumber: "20232020172",
      firstName: "Valentina",
      lastName: "Rojas",
      email: "vrojas@udistrital.edu.co",
      globalRole: "MEMBER",
      primaryGroupId: "G-GLUD",
      active: true,
      createdAt: "2026-11-27T14:30:00Z",
    },
    memberships: [
      {
        groupId: "G-GLUD",
        groupName: "GLUD",
        groupRole: "MEMBER",
        status: "ACTIVE",
      },
    ],
  },
  "1000000001": {
    requiresPasswordChange: true,
    user: {
      id: "U002",
      documentNumber: "1000000001",
      firstName: "Camilo",
      lastName: "Méndez",
      email: "cmendez@udistrital.edu.co",
      globalRole: "GLOBAL_ADMIN",
      primaryGroupId: "G-GLUD",
      active: true,
      createdAt: "2026-11-27T14:30:00Z",
    },
    memberships: [
      {
        groupId: "G-GLUD",
        groupName: "GLUD",
        groupRole: "GROUP_ADMIN",
        status: "ACTIVE",
      },
    ],
  },
};

function getDemoPassword(documentNumber: string): string | undefined {
  if (documentNumber === "20232020172") {
    return process.env.MOCK_MEMBER_PASSWORD;
  }
  if (documentNumber === "1000000001") {
    return process.env.MOCK_ADMIN_PASSWORD;
  }
  return undefined;
}

const sessions = new Map<string, MockSession>();

export function resetAuthMockSessions(): void {
  sessions.clear();
}

function readCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const prefix = `${name}=`;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

function jsonNoStore(
  body: unknown,
  status: number,
  requestId: string,
  extraHeaders?: [string, string][],
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Request-Id": requestId,
  });
  for (const [k, v] of extraHeaders ?? []) {
    headers.append(k, v);
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function emptyNoStore(
  status: number,
  requestId: string,
  extraHeaders?: [string, string][],
): Response {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Request-Id": requestId,
  });
  for (const [k, v] of extraHeaders ?? []) {
    headers.append(k, v);
  }
  return new Response(null, { status, headers });
}

async function parseJson<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

async function handleMockLogin(
  request: Request,
  instance: string,
  requestId: string,
): Promise<Response> {
  const body = await parseJson<Partial<LoginRequest>>(request);
  if (!body?.documentNumber || !body.password) {
    return problemJsonResponse(
      createProblem({
        status: 400,
        code: "VALIDATION_ERROR",
        title: "Solicitud inválida",
        detail: "Debes enviar documentNumber y password.",
        instance,
        requestId,
      }),
    );
  }

  const demo = DEMO_USERS[body.documentNumber];
  const expectedPassword = getDemoPassword(body.documentNumber);
  if (!demo || !expectedPassword || expectedPassword !== body.password) {
    return problemJsonResponse(
      createProblem({
        status: 401,
        code: "INVALID_CREDENTIALS",
        title: "Credenciales inválidas",
        detail: "Documento o contraseña incorrectos.",
        instance,
        requestId,
      }),
    );
  }

  const sessionId = `sess_${crypto.randomUUID()}`;
  const csrfToken = `csrf_${crypto.randomUUID()}`;
  sessions.set(sessionId, {
    user: demo.user,
    memberships: demo.memberships,
    requiresPasswordChange: demo.requiresPasswordChange,
    csrfToken,
    password: expectedPassword,
  });

  const payload: LoginResponse = {
    user: demo.user,
    memberships: demo.memberships,
    requiresPasswordChange: demo.requiresPasswordChange,
    csrfToken,
  };

  return jsonNoStore(payload, 200, requestId, [
    [
      "Set-Cookie",
      `${SESSION_COOKIE}=${encodeURIComponent(sessionId)}; Path=/; HttpOnly; SameSite=Lax`,
    ],
    [
      "Set-Cookie",
      `${CSRF_COOKIE}=${encodeURIComponent(csrfToken)}; Path=/; SameSite=Lax`,
    ],
  ]);
}

function handleMockSession(session: MockSession, requestId: string): Response {
  const payload: SessionResponse = {
    user: session.user,
    memberships: session.memberships,
    requiresPasswordChange: session.requiresPasswordChange,
    csrfToken: session.csrfToken,
  };
  return jsonNoStore(payload, 200, requestId);
}

function handleMockLogout(sessionId: string, requestId: string): Response {
  sessions.delete(sessionId);
  return emptyNoStore(204, requestId, [
    ["Set-Cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`],
    ["Set-Cookie", `${CSRF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`],
  ]);
}

async function handleMockLogoutAll(
  request: Request,
  session: MockSession,
  instance: string,
  requestId: string,
): Promise<Response> {
  const body = await parseJson<Partial<LogoutAllRequest>>(request);
  if (!body?.password || body.password !== session.password) {
    return problemJsonResponse(
      createProblem({
        status: 403,
        code: "INVALID_CREDENTIALS",
        title: "Contraseña incorrecta",
        detail: "No se pudo confirmar la contraseña actual.",
        instance,
        requestId,
      }),
    );
  }

  for (const [key, item] of sessions.entries()) {
    if (item.user.id === session.user.id) {
      sessions.delete(key);
    }
  }

  return emptyNoStore(204, requestId, [
    ["Set-Cookie", `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`],
    ["Set-Cookie", `${CSRF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`],
  ]);
}

async function handleMockChangePassword(
  request: Request,
  session: MockSession,
  sessionId: string,
  instance: string,
  requestId: string,
): Promise<Response> {
  const body = await parseJson<Partial<ChangePasswordRequest>>(request);
  if (
    !body?.currentPassword ||
    !body?.newPassword ||
    body.currentPassword !== session.password
  ) {
    return problemJsonResponse(
      createProblem({
        status: 403,
        code: "INVALID_CREDENTIALS",
        title: "Contraseña actual inválida",
        detail: "La contraseña actual no coincide.",
        instance,
        requestId,
      }),
    );
  }

  if (body.newPassword.length < 12 || body.newPassword.length > 128) {
    return problemJsonResponse(
      createProblem({
        status: 422,
        code: "VALIDATION_ERROR",
        title: "Contraseña inválida",
        detail: "La nueva contraseña debe tener entre 12 y 128 caracteres.",
        instance,
        requestId,
        errors: [
          {
            field: "newPassword",
            message: "Debe tener entre 12 y 128 caracteres",
          },
        ],
      }),
    );
  }

  if (
    body.newPassword === body.currentPassword ||
    body.newPassword === session.user.documentNumber ||
    body.newPassword === session.user.email
  ) {
    return problemJsonResponse(
      createProblem({
        status: 422,
        code: "VALIDATION_ERROR",
        title: "Contraseña inválida",
        detail: "La nueva contraseña no puede coincidir con la actual, el documento o el correo.",
        instance,
        requestId,
        errors: [
          {
            field: "newPassword",
            message: "Debe ser diferente de la contraseña actual y de tus datos de cuenta",
          },
        ],
      }),
    );
  }

  session.password = body.newPassword;
  session.requiresPasswordChange = false;
  for (const [key, item] of sessions.entries()) {
    if (key !== sessionId && item.user.id === session.user.id) {
      sessions.delete(key);
    }
  }
  return emptyNoStore(204, requestId);
}

export async function handleAuthMock(params: {
  request: Request;
  route: { path: AllowedAuthPath; method: AllowedMethod };
  requestId: string;
}): Promise<Response> {
  const { request, route, requestId } = params;
  const instance = `/api/v1${route.path}`;

  if (route.path === "/auth/login") {
    return handleMockLogin(request, instance, requestId);
  }

  const sessionId = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  const session = sessionId ? sessions.get(sessionId) : undefined;

  if (!sessionId || !session) {
    return problemJsonResponse(
      createProblem({
        status: 401,
        code: "SESSION_EXPIRED",
        title: "Sesión no válida o expirada",
        detail: "Debes iniciar sesión para continuar.",
        instance,
        requestId,
      }),
    );
  }

  if (route.path === "/auth/session") {
    return handleMockSession(session, requestId);
  }

  const csrfHeader = request.headers.get("x-csrf-token");
  if (!csrfHeader || csrfHeader !== session.csrfToken) {
    return problemJsonResponse(
      createProblem({
        status: 403,
        code: "CSRF_VALIDATION_FAILED",
        title: "Validación CSRF fallida",
        detail: "Token CSRF ausente o inválido.",
        instance,
        requestId,
      }),
    );
  }

  if (route.path === "/auth/logout") {
    return handleMockLogout(sessionId, requestId);
  }

  if (session.requiresPasswordChange && route.path !== "/auth/change-password") {
    return problemJsonResponse(
      createProblem({
        status: 403,
        code: "PASSWORD_CHANGE_REQUIRED",
        title: "Cambio de contraseña obligatorio",
        detail: "Debes actualizar tu contraseña temporal antes de continuar.",
        instance,
        requestId,
      }),
    );
  }

  if (route.path === "/auth/logout-all") {
    return handleMockLogoutAll(request, session, instance, requestId);
  }

  return handleMockChangePassword(
    request,
    session,
    sessionId,
    instance,
    requestId,
  );
}
