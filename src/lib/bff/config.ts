export type ApiMode = "mock" | "proxy";

export type RuntimeApiConfig =
  | { mode: "mock" }
  | { mode: "proxy"; upstreamOrigin: string; upstreamBasePath: string };

export class BffConfigError extends Error {
  readonly code: string;

  constructor(message: string, code = "BFF_CONFIGURATION_ERROR") {
    super(message);
    this.name = "BffConfigError";
    this.code = code;
  }
}

export function getRuntimeApiConfig(
  env: NodeJS.ProcessEnv = process.env,
): RuntimeApiConfig {
  const isProduction = env.NODE_ENV === "production";
  const rawMode = env.API_MODE?.trim();

  if (isProduction) {
    if (rawMode !== "proxy") {
      throw new BffConfigError(
        "En producción API_MODE debe ser exactamente 'proxy'.",
      );
    }
  } else if (rawMode !== "mock" && rawMode !== "proxy") {
    throw new BffConfigError(
      "API_MODE debe definirse explícitamente como 'mock' o 'proxy'.",
    );
  }

  if (rawMode === "mock") {
    return { mode: "mock" };
  }

  const rawUrl = env.COWORKING_API_URL?.trim();
  if (!rawUrl) {
    throw new BffConfigError(
      "COWORKING_API_URL es obligatoria cuando API_MODE=proxy.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new BffConfigError(
      "COWORKING_API_URL no es una URL válida.",
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new BffConfigError(
      "COWORKING_API_URL debe usar protocolo http o https.",
    );
  }

  let normalizedPath = parsed.pathname;
  while (normalizedPath.endsWith("/")) {
    normalizedPath = normalizedPath.slice(0, -1);
  }

  return {
    mode: "proxy",
    upstreamOrigin: parsed.origin,
    upstreamBasePath: normalizedPath,
  };
}
