const CLOCK_SKEW_THRESHOLD_MS = 2_000;

let clockOffsetMs = 0;

export function syncServerClock(
  serverNow: Date | null | undefined,
  clientNowMs: number = Date.now(),
): void {
  if (serverNow == null) {
    return;
  }

  const serverMs = serverNow.getTime();

  if (!Number.isFinite(serverMs) || !Number.isFinite(clientNowMs)) {
    return;
  }

  const deltaMs = serverMs - clientNowMs;
  clockOffsetMs = Math.abs(deltaMs) > CLOCK_SKEW_THRESHOLD_MS ? deltaMs : 0;
}

export function getServerClockOffsetMs(): number {
  return clockOffsetMs;
}

export function resetServerClock(): void {
  clockOffsetMs = 0;
}
