import { formatCountdownMmSs, getRemainingSeconds } from '@/shared/lib/clock';

export const COUNTDOWN_URGENCY = {
  NORMAL: 'normal',
  WARNING: 'warning',
  CRITICAL: 'critical',
} as const;

export type CountdownUrgency = (typeof COUNTDOWN_URGENCY)[keyof typeof COUNTDOWN_URGENCY];

export type CountdownView = {
  text: string;
  urgency: CountdownUrgency;
  isExpired: boolean;
};

export const COUNTDOWN_WARNING_SECONDS = 180;
export const COUNTDOWN_CRITICAL_SECONDS = 60;

export function getCountdownUrgency(seconds: number): CountdownUrgency {
  if (seconds <= COUNTDOWN_CRITICAL_SECONDS) {
    return COUNTDOWN_URGENCY.CRITICAL;
  }

  if (seconds <= COUNTDOWN_WARNING_SECONDS) {
    return COUNTDOWN_URGENCY.WARNING;
  }

  return COUNTDOWN_URGENCY.NORMAL;
}

export function formatDeadlineCountdown(
  deadline: Date | null | undefined,
  nowMs: number,
  trackUrgency: boolean,
): CountdownView | null {
  const seconds = getRemainingSeconds(deadline, nowMs);

  if (seconds === null) {
    return null;
  }

  const isExpired = seconds === 0;
  const urgency =
    trackUrgency && !isExpired ? getCountdownUrgency(seconds) : COUNTDOWN_URGENCY.NORMAL;

  return {
    text: formatCountdownMmSs(seconds),
    urgency,
    isExpired,
  };
}
