import { sql } from 'drizzle-orm';
import { boolean, check, integer, jsonb, pgTable, timestamp } from 'drizzle-orm/pg-core';
import type { StoredNotificationCategories } from '@/modules/users/types/user-settings.types';
import { users } from './users';

export const userSettings = pgTable(
  'user_settings',
  {
    userId: integer()
      .primaryKey()
      .references(() => users.userId, { onDelete: 'cascade' }),
    notificationCategories: jsonb()
      .$type<StoredNotificationCategories>()
      .notNull()
      .default(sql`'{}'::jsonb`),
    soundEnabled: boolean().notNull().default(true),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check(
      'user_settings_notification_categories_object_check',
      sql`jsonb_typeof(${table.notificationCategories}) = 'object'`,
    ),
  ],
);
