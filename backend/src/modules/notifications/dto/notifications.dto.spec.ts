import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { SORT_DIRECTION } from '@/common/constants/list.constants';
import {
  NOTIFICATIONS_BATCH_READ_MAX,
  NOTIFICATIONS_PERIOD,
  NOTIFICATIONS_READ_STATUS,
  NOTIFICATIONS_SORT_KEY,
} from '../constants/notifications.constants';
import {
  listNotificationsSchema,
  markSelectedNotificationsReadSchema,
  notificationIdParamSchema,
} from './notifications.dto';

describe('Notifications DTO schemas', () => {
  it('should accept valid cursor pagination, filtering, search, and sorting query inputs', () => {
    const empty = listNotificationsSchema.parse({});
    expect(empty.pagination).toEqual({ mode: 'cursor', limit: 20, position: null });
    expect(empty.sort).toEqual({
      key: NOTIFICATIONS_SORT_KEY.CREATED_AT,
      direction: SORT_DIRECTION.DESC,
    });
    expect(empty.status).toBeNull();
    expect(empty.categories).toBeNull();
    expect(empty.periodPreset).toBeNull();
    expect(empty.search).toBeNull();

    const filtered = listNotificationsSchema.parse({
      limit: '50',
      sort: 'createdAt:asc',
      status: NOTIFICATIONS_READ_STATUS.UNREAD,
      category: `${NOTIFICATION_CATEGORY.ORDERS},${NOTIFICATION_CATEGORY.PAYMENTS}`,
      period: NOTIFICATIONS_PERIOD.DAYS_7,
      q: '  заказ 48213  ',
    });
    expect(filtered.pagination).toEqual({ mode: 'cursor', limit: 50, position: null });
    expect(filtered.sort).toEqual({
      key: NOTIFICATIONS_SORT_KEY.CREATED_AT,
      direction: SORT_DIRECTION.ASC,
    });
    expect(filtered.status).toBe(NOTIFICATIONS_READ_STATUS.UNREAD);
    expect(filtered.categories).toEqual([
      NOTIFICATION_CATEGORY.ORDERS,
      NOTIFICATION_CATEGORY.PAYMENTS,
    ]);
    expect(filtered.periodPreset).toBe(NOTIFICATIONS_PERIOD.DAYS_7);
    expect(filtered.search).toBe('заказ 48213');

    expect(listNotificationsSchema.safeParse({ limit: '100' }).success).toBe(true);
    expect(listNotificationsSchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ page: '1' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ sort: 'title:asc' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ status: 'archived' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ period: 'year' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ category: 'unknown' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ category: 'chat' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ q: '   ' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ userId: '2' }).success).toBe(false);
  });

  it('should validate positive integer notificationId params strictly', () => {
    expect(notificationIdParamSchema.parse({ notificationId: '42' })).toEqual({
      notificationId: 42,
    });
    expect(notificationIdParamSchema.safeParse({ notificationId: '0' }).success).toBe(false);
    expect(notificationIdParamSchema.safeParse({ notificationId: 'abc' }).success).toBe(false);
  });

  it('should validate and deduplicate bounded mark-selected payloads strictly', () => {
    expect(markSelectedNotificationsReadSchema.parse({ notificationIds: [5, 2, 5, 9] })).toEqual({
      notificationIds: [5, 2, 9],
    });

    expect(markSelectedNotificationsReadSchema.safeParse({ notificationIds: [] }).success).toBe(
      false,
    );
    expect(markSelectedNotificationsReadSchema.safeParse({ notificationIds: [0] }).success).toBe(
      false,
    );
    expect(markSelectedNotificationsReadSchema.safeParse({ notificationIds: ['5'] }).success).toBe(
      false,
    );
    expect(
      markSelectedNotificationsReadSchema.safeParse({ notificationIds: [1], extra: true }).success,
    ).toBe(false);

    const oversized = Array.from({ length: NOTIFICATIONS_BATCH_READ_MAX + 1 }, (_, i) => i + 1);
    expect(
      markSelectedNotificationsReadSchema.safeParse({ notificationIds: oversized }).success,
    ).toBe(false);
  });
});
