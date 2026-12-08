import { and, eq, inArray, isNull, max, type SQL } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { ListFetch } from '@/common/database/paginate';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import { notifications, roles, users } from '@/database/schema';
import type { NotificationRow } from '../mappers/notifications.mapper';
import type { CreateNotificationInput } from '../types/notifications.types';
import { allowedCategoriesForRole } from './notifications-filters';

export const NOTIFICATION_SELECT_COLUMNS = {
  notificationId: notifications.notificationId,
  userId: notifications.userId,
  category: notifications.category,
  eventType: notifications.eventType,
  title: notifications.title,
  body: notifications.body,
  payload: notifications.payload,
  createdAt: notifications.createdAt,
  readAt: notifications.readAt,
};

export function insertNotificationRows(
  tx: Transaction,
  rows: readonly CreateNotificationInput[],
): Promise<NotificationRow[]> {
  if (rows.length === 0) {
    return Promise.resolve([]);
  }

  return tx
    .insert(notifications)
    .values(
      rows.map((row) => ({
        userId: row.userId,
        category: row.category,
        eventType: row.eventType,
        title: row.title,
        body: row.body,
        payload: row.payload ?? {},
        eventKey: row.eventKey,
      })),
    )
    .onConflictDoNothing()
    .returning(NOTIFICATION_SELECT_COLUMNS);
}

export async function findActiveUserIdsByRole(
  executor: Database | Transaction,
  roleName: RoleName = ROLE.MANAGER,
): Promise<number[]> {
  const rows = await executor
    .select({ userId: users.userId })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .where(and(eq(roles.name, roleName), isNull(users.deletedAt), eq(users.isBlocked, false)));

  return rows.map((row) => row.userId);
}

export function fetchUserNotificationRows(
  db: Database,
  { where, orderBy, limit, offset, sortValue }: ListFetch,
) {
  return db
    .select({ ...NOTIFICATION_SELECT_COLUMNS, sortValue })
    .from(notifications)
    .where(where)
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset);
}

export async function findMaxNotificationId(
  db: Database,
  where: SQL | undefined,
): Promise<number | null> {
  const [row] = await db
    .select({ maxId: max(notifications.notificationId) })
    .from(notifications)
    .where(where);

  return row?.maxId ?? null;
}

export function readUnreadNotificationCount(
  db: Database,
  userId: number,
  role?: RoleName,
): Promise<number> {
  return db.$count(
    notifications,
    and(
      eq(notifications.userId, userId),
      isNull(notifications.readAt),
      role ? inArray(notifications.category, allowedCategoriesForRole(role)) : undefined,
    ),
  );
}

export async function findUserNotificationById(
  db: Database,
  userId: number,
  notificationId: number,
): Promise<NotificationRow | null> {
  const [row] = await db
    .select(NOTIFICATION_SELECT_COLUMNS)
    .from(notifications)
    .where(and(eq(notifications.notificationId, notificationId), eq(notifications.userId, userId)))
    .limit(SINGLE_ROW_LIMIT);

  return row ?? null;
}
