import { sql } from 'drizzle-orm';
import { check, integer, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core';
import { USER_AVATAR_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { users } from './users';

export const userAvatars = pgTable(
  'user_avatars',
  {
    userId: integer()
      .primaryKey()
      .references(() => users.userId, { onDelete: 'cascade' }),
    objectKey: varchar({ length: USER_AVATAR_FIELD_LENGTH.OBJECT_KEY }).notNull().unique(),
    sizeBytes: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check('user_avatars_size_bytes_positive_check', sql`${table.sizeBytes} > 0`)],
);
