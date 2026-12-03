import { z } from 'zod';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { LIST_CURSOR_FIRST_PAGE } from '@/common/constants/list.constants';
import { NOTIFICATION_CATEGORY_VALUES } from '@/common/enums/notification-category.enum';
import {
  csvEnumSchema,
  listSearchSchema,
  listSortParamSchema,
  resolveListQuery,
  unknownParameterError,
} from '@/common/schemas/list-query.schema';
import { listPaginationShape } from '@/common/schemas/pagination.schema';
import {
  NOTIFICATIONS_BATCH_READ_MAX,
  NOTIFICATIONS_MESSAGES,
  NOTIFICATIONS_PAGE_SIZE_DEFAULT,
  NOTIFICATIONS_PAGE_SIZE_MAX,
  NOTIFICATIONS_PERIOD_VALUES,
  NOTIFICATIONS_READ_STATUS_VALUES,
} from '../constants/notifications.constants';
import { NOTIFICATIONS_SORT } from '../utils/notifications-sort';

const pagination = listPaginationShape(NOTIFICATIONS_PAGE_SIZE_DEFAULT);

export const listNotificationsSchema = z
  .strictObject(
    {
      limit: pagination.limit,
      cursor: pagination.cursor,
      sort: listSortParamSchema,
      status: z
        .enum(NOTIFICATIONS_READ_STATUS_VALUES, { error: NOTIFICATIONS_MESSAGES.STATUS_INVALID })
        .optional(),
      category: csvEnumSchema(NOTIFICATION_CATEGORY_VALUES).optional(),
      period: z
        .enum(NOTIFICATIONS_PERIOD_VALUES, { error: NOTIFICATIONS_MESSAGES.PERIOD_INVALID })
        .optional(),
      q: listSearchSchema.optional(),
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
      {
        limit: query.limit,
        cursor: query.cursor ?? LIST_CURSOR_FIRST_PAGE,
        sort: query.sort,
      },
      NOTIFICATIONS_SORT,
      ctx,
    );

    return list
      ? {
          ...list,
          status: query.status ?? null,
          categories: query.category ?? null,
          periodPreset: query.period ?? null,
          search: query.q ?? null,
        }
      : z.NEVER;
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

const positiveNotificationIdSchema = z
  .number({ error: NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID })
  .int(NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID)
  .positive(NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID)
  .max(DB_INTEGER_MAX, NOTIFICATIONS_MESSAGES.NOTIFICATION_ID_INVALID);

export const markSelectedNotificationsReadSchema = z
  .strictObject(
    {
      notificationIds: z
        .array(positiveNotificationIdSchema, { error: NOTIFICATIONS_MESSAGES.IDS_REQUIRED })
        .min(1, NOTIFICATIONS_MESSAGES.IDS_REQUIRED)
        .max(NOTIFICATIONS_BATCH_READ_MAX, NOTIFICATIONS_MESSAGES.IDS_TOO_MANY),
    },
    { error: unknownParameterError },
  )
  .transform((dto) => ({
    notificationIds: [...new Set(dto.notificationIds)],
  }));

export type MarkSelectedNotificationsReadDto = z.infer<typeof markSelectedNotificationsReadSchema>;
