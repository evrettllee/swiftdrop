import type { NotificationItem } from '@/shared/api';
import { APP_LOCALE, APP_TIME_ZONE } from '@/shared/config';
import { calendarToday, shiftCalendarDate } from '@/shared/lib/calendar';
import { NOTIFICATION_TEXTS } from '../config/notification-config';

export type NotificationDateGroup = {
  key: string;
  label: string;
  items: NotificationItem[];
};

const YEAR_LENGTH = 4;

const DAY_MONTH_FORMAT = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIME_ZONE,
  day: 'numeric',
  month: 'long',
});

const DAY_MONTH_YEAR_FORMAT = new Intl.DateTimeFormat(APP_LOCALE, {
  timeZone: APP_TIME_ZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function formatDateGroupLabel(date: Date, dayKey: string, now: Date): string {
  const todayKey = calendarToday(now);
  if (dayKey === todayKey) {
    return NOTIFICATION_TEXTS.DATE_TODAY;
  }
  const yesterdayKey = shiftCalendarDate(todayKey, -1);
  if (dayKey === yesterdayKey) {
    return NOTIFICATION_TEXTS.DATE_YESTERDAY;
  }

  return dayKey.slice(0, YEAR_LENGTH) === todayKey.slice(0, YEAR_LENGTH)
    ? DAY_MONTH_FORMAT.format(date)
    : DAY_MONTH_YEAR_FORMAT.format(date);
}

export function groupNotificationsByDate(
  items: readonly NotificationItem[],
  now: Date = new Date(),
): NotificationDateGroup[] {
  const groups: NotificationDateGroup[] = [];

  for (const item of items) {
    const key = calendarToday(item.createdAt);
    const last = groups.at(-1);

    if (last !== undefined && last.key === key) {
      last.items.push(item);
    } else {
      groups.push({
        key,
        label: formatDateGroupLabel(item.createdAt, key, now),
        items: [item],
      });
    }
  }

  return groups;
}
