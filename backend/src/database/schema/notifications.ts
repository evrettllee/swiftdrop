import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { NOTIFICATIONS_USER_EVENT_KEY_INDEX } from '@/common/constants/database.constants';
import { NOTIFICATION_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { NOTIFICATION_CATEGORY_VALUES } from '@/common/enums/notification-category.enum';
import { sqlIntegerLiteral } from '../sql-literal';
import { users } from './users';

export const notificationCategoryEnum = pgEnum(
  'notification_category',
  NOTIFICATION_CATEGORY_VALUES,
);

export type NotificationNavigationPayload = {
  orderId?: number;
  offerId?: number;
  paymentId?: number;
  messageId?: number;
  ticketId?: number;
  reviewId?: number;
  section?: 'profile' | 'security';
};

export const notifications = pgTable(
  'notifications',
  {
    notificationId: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer()
      .notNull()
      .references(() => users.userId),
    category: notificationCategoryEnum().notNull(),
    eventType: varchar({ length: NOTIFICATION_FIELD_LENGTH.EVENT_TYPE }).notNull(),
    title: varchar({ length: NOTIFICATION_FIELD_LENGTH.TITLE }).notNull(),
    body: varchar({ length: NOTIFICATION_FIELD_LENGTH.BODY }).notNull(),
    payload: jsonb()
      .$type<NotificationNavigationPayload>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    eventKey: varchar({ length: NOTIFICATION_FIELD_LENGTH.EVENT_KEY }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    readAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index('notifications_user_history_idx').on(
      table.userId,
      table.createdAt.desc(),
      table.notificationId.desc(),
    ),
    index('notifications_unread_user_idx')
      .on(table.userId)
      .where(sql`${table.readAt} IS NULL`),
    index('notifications_read_cleanup_idx')
      .on(table.readAt)
      .where(sql`${table.readAt} IS NOT NULL`),
    uniqueIndex(NOTIFICATIONS_USER_EVENT_KEY_INDEX)
      .on(table.userId, table.eventKey)
      .where(sql`${table.eventKey} IS NOT NULL`),
    check('notifications_payload_object_check', sql`jsonb_typeof(${table.payload}) = 'object'`),
    check(
      'notifications_title_length_check',
      sql`char_length(${table.title}) BETWEEN 1 AND ${sqlIntegerLiteral(NOTIFICATION_FIELD_LENGTH.TITLE)}`,
    ),
    check(
      'notifications_body_length_check',
      sql`char_length(${table.body}) BETWEEN 1 AND ${sqlIntegerLiteral(NOTIFICATION_FIELD_LENGTH.BODY)}`,
    ),
    check('notifications_event_type_non_empty_check', sql`char_length(${table.eventType}) >= 1`),
  ],
);
