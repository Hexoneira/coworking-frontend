export interface MockIdempotentEntry {
  body: unknown;
  status: number;
}

interface StoredEntry extends MockIdempotentEntry {
  fingerprint: string;
}

const entries = new Map<string, StoredEntry>();

function fingerprint(body: unknown): string {
  return JSON.stringify(body) ?? "undefined";
}

export function readMockIdempotency(params: {
  actorId: string;
  operation: string;
  key: string | null;
  body: unknown;
}): MockIdempotentEntry | null {
  if (!params.key) throw new Error("IDEMPOTENCY_KEY_REQUIRED");
  const stored = entries.get(`${params.actorId}:${params.operation}:${params.key}`);
  if (!stored) return null;
  if (stored.fingerprint !== fingerprint(params.body)) throw new Error("IDEMPOTENCY_CONFLICT");
  return { body: stored.body, status: stored.status };
}

export function writeMockIdempotency(params: {
  actorId: string;
  operation: string;
  key: string;
  requestBody: unknown;
  body: unknown;
  status: number;
}): void {
  entries.set(`${params.actorId}:${params.operation}:${params.key}`, {
    fingerprint: fingerprint(params.requestBody),
    body: params.body,
    status: params.status,
  });
}

export async function runMockIdempotent<T>(params: {
  actorId: string;
  operation: string;
  key: string | null;
  requestBody: unknown;
  status: number;
  produce: () => T | Promise<T>;
}): Promise<{ body: T; status: number; replay: boolean }> {
  const existing = readMockIdempotency({
    actorId: params.actorId,
    operation: params.operation,
    key: params.key,
    body: params.requestBody,
  });
  if (existing) return { body: existing.body as T, status: existing.status, replay: true };
  const body = await params.produce();
  writeMockIdempotency({
    actorId: params.actorId,
    operation: params.operation,
    key: params.key!,
    requestBody: params.requestBody,
    body,
    status: params.status,
  });
  return { body, status: params.status, replay: false };
}

export function resetMockIdempotency(): void {
  entries.clear();
}
