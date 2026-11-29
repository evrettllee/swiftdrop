import { SORT_DIRECTION, SORT_VALUE_KIND } from '@/common/constants/list.constants';
import type { SortSpec } from '@/common/database/list-sort';
import { notifications } from '@/database/schema';
import { NOTIFICATIONS_SORT_KEY } from '../constants/notifications.constants';

export type NotificationsSortKey =
  (typeof NOTIFICATIONS_SORT_KEY)[keyof typeof NOTIFICATIONS_SORT_KEY];

export const NOTIFICATIONS_SORT: SortSpec<NotificationsSortKey> = {
  whitelist: {
    [NOTIFICATIONS_SORT_KEY.CREATED_AT]: {
      column: notifications.createdAt,
      kind: SORT_VALUE_KIND.TIMESTAMP,
    },
  },
  idColumn: notifications.notificationId,
  defaultSort: {
    key: NOTIFICATIONS_SORT_KEY.CREATED_AT,
    direction: SORT_DIRECTION.DESC,
  },
};
