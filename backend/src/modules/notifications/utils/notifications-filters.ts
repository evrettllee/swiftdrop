import { and, eq, gte, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { APP_TIME_ZONE, MS_PER_DAY } from '@/common/constants/time.constants';
import {
  NOTIFICATION_CATEGORY,
  type NotificationCategory,
} from '@/common/enums/notification-category.enum';
import type { RoleName } from '@/common/enums/role.enum';
import { zonedDayStart } from '@/common/utils/date-range';
import { escapeLike } from '@/common/utils/escape-like';
import { notifications } from '@/database/schema';
import { ROLE_CONFIGURABLE_CATEGORIES } from '@/modules/users/constants/user-settings.constants';
import {
  NOTIFICATIONS_PERIOD_DAY_OFFSETS,
  NOTIFICATIONS_READ_STATUS,
  type NotificationsPeriodPreset,
} from '../constants/notifications.constants';
import type { ListNotificationsDto } from '../dto/notifications.dto';

const CALENDAR_DATE_LENGTH = 10;
const CALENDAR_FORMAT = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const REFERENCE_TOKEN_PATTERN = /(?:^|[\s#№])(\d{1,10})(?=$|[\s,.!?])/;

export function allowedCategoriesForRole(role: RoleName): readonly NotificationCategory[] {
  return [...ROLE_CONFIGURABLE_CATEGORIES[role], NOTIFICATION_CATEGORY.SECURITY];
}

function periodStartDate(preset: NotificationsPeriodPreset, now: Date): Date {
  const todayCalendar = CALENDAR_FORMAT.format(now);
  const offsetDays = NOTIFICATIONS_PERIOD_DAY_OFFSETS[preset];
  const shiftedMs = Date.parse(`${todayCalendar}T00:00:00Z`) - offsetDays * MS_PER_DAY;
  const startCalendar = new Date(shiftedMs).toISOString().slice(0, CALENDAR_DATE_LENGTH);

  return zonedDayStart(startCalendar, APP_TIME_ZONE);
}

function extractReferenceDigits(search: string): string | null {
  const match = REFERENCE_TOKEN_PATTERN.exec(search);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);

  return Number.isInteger(value) && value > 0 && value <= DB_INTEGER_MAX ? match[1] : null;
}

function buildSearchCondition(search: string): SQL | undefined {
  const pattern = `%${escapeLike(search)}%`;
  const referenceDigits = extractReferenceDigits(search);
  const titleMatch = ilike(notifications.title, pattern);
  const bodyMatch = ilike(notifications.body, pattern);

  if (referenceDigits === null) {
    return or(titleMatch, bodyMatch);
  }

  return or(
    titleMatch,
    bodyMatch,
    sql`${notifications.payload}->>'orderId' = ${referenceDigits}`,
    sql`${notifications.payload}->>'ticketId' = ${referenceDigits}`,
  );
}

export function buildNotificationsWhere(
  userId: number,
  query: ListNotificationsDto,
  role?: RoleName,
  now: Date = new Date(),
): SQL {
  const ownerCondition = eq(notifications.userId, userId);
  const conditions: SQL[] = [ownerCondition];
  const allowedCategories = role ? allowedCategoriesForRole(role) : null;

  if (query.categories !== null) {
    const filtered = allowedCategories
      ? query.categories.filter((category) => allowedCategories.includes(category))
      : query.categories;

    conditions.push(filtered.length > 0 ? inArray(notifications.category, filtered) : sql`false`);
  } else if (allowedCategories !== null) {
    conditions.push(inArray(notifications.category, allowedCategories));
  }

  if (query.status === NOTIFICATIONS_READ_STATUS.UNREAD) {
    conditions.push(isNull(notifications.readAt));
  } else if (query.status === NOTIFICATIONS_READ_STATUS.READ) {
    conditions.push(isNotNull(notifications.readAt));
  }

  if (query.periodPreset !== null) {
    conditions.push(gte(notifications.createdAt, periodStartDate(query.periodPreset, now)));
  }

  if (query.search !== null) {
    const searchCondition = buildSearchCondition(query.search);
    if (searchCondition !== undefined) {
      conditions.push(searchCondition);
    }
  }

  return and(...conditions) ?? ownerCondition;
}
