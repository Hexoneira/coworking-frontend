export function generateRequestId(): string {
  return `req_${crypto.randomUUID()}`;
}

export function generateIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function isRetryableHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

export type OperationOutcome = "settled" | "retryable";

export class IdempotencyKeyManager {
  private readonly pendingKeys = new Map<string, string>();

  acquire(operationKey: string): string {
    const existing = this.pendingKeys.get(operationKey);
    if (existing) {
      return existing;
    }
    const created = generateIdempotencyKey();
    this.pendingKeys.set(operationKey, created);
    return created;
  }

  resolve(operationKey: string, outcome: OperationOutcome): void {
    if (outcome === "settled") {
      this.pendingKeys.delete(operationKey);
    }
  }

  peek(operationKey: string): string | undefined {
    return this.pendingKeys.get(operationKey);
  }

  reset(operationKey: string): void {
    this.pendingKeys.delete(operationKey);
  }

  clear(): void {
    this.pendingKeys.clear();
  }
}
