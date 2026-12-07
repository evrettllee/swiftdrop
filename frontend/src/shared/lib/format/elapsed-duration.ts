import { MS_PER_MINUTE } from '@/shared/config';

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MINUTES_PER_DAY = HOURS_PER_DAY * MINUTES_PER_HOUR;

const ELAPSED_TEXTS = {
  LESS_THAN_MINUTE: 'Менее минуты',
  LESS_THAN_MINUTE_LOWERCASE: 'менее минуты',
  minute: (value: number): string => `${value} мин`,
  hour: (value: number): string => `${value} ч`,
  day: (value: number): string => `${value} д`,
} as const;

export type ElapsedDuration = {
  compact: string;
  compactLowercase: string;
  full: string;
  hasOmittedUnits: boolean;
};

export function elapsedMsBetween(since: Date | null | undefined, nowMs: number): number | null {
  if (since === null || since === undefined) {
    return null;
  }

  const sinceMs = since.getTime();

  if (!Number.isFinite(sinceMs) || !Number.isFinite(nowMs)) {
    return null;
  }

  return Math.max(0, nowMs - sinceMs);
}

export function formatElapsedFromMinutes(
  minutes: number | null | undefined,
): ElapsedDuration | null {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes) || minutes < 0) {
    return null;
  }

  const total = Math.floor(minutes);

  if (total === 0) {
    return {
      compact: ELAPSED_TEXTS.LESS_THAN_MINUTE,
      compactLowercase: ELAPSED_TEXTS.LESS_THAN_MINUTE_LOWERCASE,
      full: ELAPSED_TEXTS.LESS_THAN_MINUTE,
      hasOmittedUnits: false,
    };
  }

  if (total < MINUTES_PER_HOUR) {
    const text = ELAPSED_TEXTS.minute(total);

    return { compact: text, compactLowercase: text, full: text, hasOmittedUnits: false };
  }

  if (total < MINUTES_PER_DAY) {
    const hours = Math.floor(total / MINUTES_PER_HOUR);
    const remMinutes = total % MINUTES_PER_HOUR;
    const text =
      remMinutes === 0
        ? ELAPSED_TEXTS.hour(hours)
        : `${ELAPSED_TEXTS.hour(hours)} ${ELAPSED_TEXTS.minute(remMinutes)}`;

    return { compact: text, compactLowercase: text, full: text, hasOmittedUnits: false };
  }

  const days = Math.floor(total / MINUTES_PER_DAY);
  const remAfterDays = total % MINUTES_PER_DAY;
  const hours = Math.floor(remAfterDays / MINUTES_PER_HOUR);
  const remMinutes = remAfterDays % MINUTES_PER_HOUR;
  const compact =
    hours === 0
      ? ELAPSED_TEXTS.day(days)
      : `${ELAPSED_TEXTS.day(days)} ${ELAPSED_TEXTS.hour(hours)}`;
  const full = [
    ELAPSED_TEXTS.day(days),
    hours > 0 ? ELAPSED_TEXTS.hour(hours) : null,
    remMinutes > 0 ? ELAPSED_TEXTS.minute(remMinutes) : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' ');

  return {
    compact,
    compactLowercase: compact,
    full,
    hasOmittedUnits: remMinutes > 0,
  };
}

export function formatElapsedFromSeconds(
  seconds: number | null | undefined,
): ElapsedDuration | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return null;
  }

  return formatElapsedFromMinutes(Math.floor(seconds / SECONDS_PER_MINUTE));
}

export function formatElapsedFromMs(ms: number | null | undefined): ElapsedDuration | null {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return null;
  }

  return formatElapsedFromMinutes(Math.floor(ms / MS_PER_MINUTE));
}
