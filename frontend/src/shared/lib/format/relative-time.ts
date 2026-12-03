import { MS_PER_MINUTE } from '@/shared/config';
import { formatShortDateTime, formatTime } from './format';

const MINUTES_PER_HOUR = 60;
const MS_PER_HOUR = MINUTES_PER_HOUR * MS_PER_MINUTE;
const HOURS_PER_DAY = 24;
const ONE_DAY_INDEX = 1;

const RELATIVE_TIME_TEXTS = {
  JUST_NOW: 'Только что',
  MINUTES_AGO: (minutes: number): string => `${minutes} мин назад`,
  HOURS_AGO: (hours: number): string => `${hours} ч назад`,
  YESTERDAY: (time: string): string => `Вчера, ${time}`,
} as const;

function startOfDayMs(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function formatNotificationTime(date: Date, now: Date = new Date()): string {
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < MS_PER_MINUTE) {
    return RELATIVE_TIME_TEXTS.JUST_NOW;
  }
  if (diffMs < MS_PER_HOUR) {
    return RELATIVE_TIME_TEXTS.MINUTES_AGO(Math.floor(diffMs / MS_PER_MINUTE));
  }
  const dayDiff = Math.round(
    (startOfDayMs(now) - startOfDayMs(date)) / (HOURS_PER_DAY * MS_PER_HOUR),
  );
  if (dayDiff === 0 && diffMs < HOURS_PER_DAY * MS_PER_HOUR) {
    return RELATIVE_TIME_TEXTS.HOURS_AGO(Math.floor(diffMs / MS_PER_HOUR));
  }
  if (dayDiff === ONE_DAY_INDEX) {
    return RELATIVE_TIME_TEXTS.YESTERDAY(formatTime(date));
  }
  return formatShortDateTime(date);
}
