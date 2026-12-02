export const QR_CREDENTIAL_LIFETIME_SECONDS = 60;

export function getQrSecondsRemaining(expiresAt: string, now: number): number {
  const expiryTime = Date.parse(expiresAt);
  if (!Number.isFinite(expiryTime)) return 0;

  const secondsRemaining = Math.ceil((expiryTime - now) / 1000);
  return Math.min(
    QR_CREDENTIAL_LIFETIME_SECONDS,
    Math.max(0, secondsRemaining),
  );
}
