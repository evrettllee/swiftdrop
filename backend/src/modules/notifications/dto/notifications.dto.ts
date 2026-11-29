import { z } from 'zod';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { LIST_CURSOR_FIRST_PAGE } from '@/common/constants/list.constants';
import { resolveListQuery, unknownParameterError } from '@/common/schemas/list-query.schema';
import { listPaginationShape } from '@/common/schemas/pagination.schema';
import {
  NOTIFICATIONS_MESSAGES,
  NOTIFICATIONS_PAGE_SIZE_DEFAULT,
  NOTIFICATIONS_PAGE_SIZE_MAX,
} from '../constants/notifications.constants';
import { NOTIFICATIONS_SORT } from '../utils/notifications-sort';

const pagination = listPaginationShape(NOTIFICATIONS_PAGE_SIZE_DEFAULT);

export const listNotificationsSchema = z
  .strictObject(
    {
      limit: pagination.limit,
      cursor: pagination.cursor,
    },
    { error: unknownParameterError },
  )
  .superRefine((query, ctx) => {
    if (query.limit !== undefined && query.limit > NOTIFICATIONS_PAGE_SIZE_MAX) {
      ctx.addIssue({
        code: 'custom',
        path: ['limit'],
        message: NOTIFICATIONS_MESSAGES.LIMIT_INVALID,
      });
    }
  })
  .transform((query, ctx) => {
    const list = resolveListQuery(
      { ...query, cursor: query.cursor ?? LIST_CURSOR_FIRST_PAGE },
      NOTIFICATIONS_SORT,
      ctx,
    );

    return list ?? z.NEVER;
  });

export type ListNotificationsDto = z.infer<typeof listNotificationsSchema>;

export const notificationIdParamSchema = z.strictObject({
  notificationId: z.coerce
    .number({ error: NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID })
    .int(NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID)
    .positive(NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID)
    .max(DB_INTEGER_MAX, NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID),
});

export type NotificationIdParamDto = z.infer<typeof notificationIdParamSchema>;
