import { MS_PER_SECOND } from '@/shared/config';
import type { Clock } from './clock';

const SECONDS_PER_MINUTE = 60;
const TWO_DIGITS = 2;
const ZERO_PAD = '0';

export function getRemainingSeconds(
  deadline: Date | null | undefined,
  nowMs: number,
): number | null {
  if (deadline == null) {
    return null;
  }

  const deadlineMs = deadline.getTime();

  if (!Number.isFinite(deadlineMs) || !Number.isFinite(nowMs)) {
    return null;
  }

  return Math.ceil(Math.max(0, deadlineMs - nowMs) / MS_PER_SECOND);
}

export function formatCountdownMmSs(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safeSeconds / SECONDS_PER_MINUTE);
  const remSeconds = safeSeconds % SECONDS_PER_MINUTE;

  return `${String(minutes).padStart(TWO_DIGITS, ZERO_PAD)}:${String(remSeconds).padStart(TWO_DIGITS, ZERO_PAD)}`;
}

function nextSecondChangeMs(deadlinesMs: readonly number[], nowMs: number): number | null {
  let minDelayMs: number | null = null;

  for (const deadlineMs of deadlinesMs) {
    const remainingMs = deadlineMs - nowMs;

    if (remainingMs > 0) {
      const rem = remainingMs % MS_PER_SECOND;
      const delayMs = rem === 0 ? MS_PER_SECOND : rem;

      if (minDelayMs === null || delayMs < minDelayMs) {
        minDelayMs = delayMs;
      }
    }
  }

  return minDelayMs;
}

export function startDeadlineTicks(
  clock: Clock,
  deadlinesMs: readonly number[],
  onTick: () => void,
): () => void {
  let timer: number | null = null;
  let disposed = false;

  function schedule(): void {
    if (disposed) {
      return;
    }

    const delayMs = nextSecondChangeMs(deadlinesMs, clock.now());

    if (delayMs === null) {
      return;
    }

    timer = clock.setTimeout(() => {
      timer = null;
      onTick();
      schedule();
    }, delayMs);
  }

  schedule();

  return () => {
    disposed = true;

    if (timer !== null) {
      clock.clearTimeout(timer);
      timer = null;
    }
  };
}
