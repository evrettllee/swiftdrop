import { and, asc, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import type { RoleName } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { notifications } from '@/database/schema';
import type { NotificationRow } from '../mappers/notifications.mapper';
import { allowedCategoriesForRole } from './notifications-filters';
import { NOTIFICATION_SELECT_COLUMNS } from './notifications-queries';

export async function markUnreadNotificationAsRead(
  db: Database,
  userId: number,
  notificationId: number,
): Promise<NotificationRow | null> {
  const [updated] = await db
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(
      and(
        eq(notifications.notificationId, notificationId),
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
      ),
    )
    .returning(NOTIFICATION_SELECT_COLUMNS);

  return updated ?? null;
}

export function markSelectedUnreadNotificationsAsRead(
  db: Database,
  userId: number,
  notificationIds: readonly number[],
): Promise<{ notificationId: number; readAt: Date | null }[]> {
  if (notificationIds.length === 0) {
    return Promise.resolve([]);
  }

  return db
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(
      and(
        eq(notifications.userId, userId),
        inArray(notifications.notificationId, notificationIds),
        isNull(notifications.readAt),
      ),
    )
    .returning({ notificationId: notifications.notificationId, readAt: notifications.readAt });
}

export function markAllUnreadNotificationsAsRead(
  db: Database,
  userId: number,
  role?: RoleName,
): Promise<{ notificationId: number; readAt: Date | null }[]> {
  return db
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(
      and(
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
        role ? inArray(notifications.category, allowedCategoriesForRole(role)) : undefined,
      ),
    )
    .returning({ notificationId: notifications.notificationId, readAt: notifications.readAt });
}

export async function deleteExpiredReadNotificationsBatch(
  db: Database,
  cutoff: Date,
  batchSize: number,
): Promise<number> {
  const expired = db
    .select({ notificationId: notifications.notificationId })
    .from(notifications)
    .where(and(isNotNull(notifications.readAt), lt(notifications.readAt, cutoff)))
    .orderBy(asc(notifications.readAt), asc(notifications.notificationId))
    .limit(batchSize);

  const deleted = await db
    .delete(notifications)
    .where(sql`${notifications.notificationId} IN (${expired})`)
    .returning({ notificationId: notifications.notificationId });

  return deleted.length;
}
