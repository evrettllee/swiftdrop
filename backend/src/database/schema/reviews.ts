import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, smallint, text, timestamp } from 'drizzle-orm/pg-core';
import {
  REVIEW_FIELD_LENGTH,
  REVIEW_RATING_BOUNDS,
} from '@/common/constants/field-lengths.constants';
import { sqlIntegerLiteral } from '../sql-literal';
import { courierProfiles } from './courier-profiles';
import { orders } from './orders';
import { users } from './users';

export const reviews = pgTable(
  'reviews',
  {
    reviewId: integer().primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer()
      .notNull()
      .unique()
      .references(() => orders.orderId),
    courierId: integer()
      .notNull()
      .references(() => courierProfiles.courierProfileId),
    clientId: integer()
      .notNull()
      .references(() => users.userId),
    rating: smallint().notNull(),
    comment: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('reviews_courier_created_idx').on(table.courierId, table.createdAt, table.reviewId),
    index('reviews_client_id_idx').on(table.clientId),
    check(
      'reviews_rating_chk',
      sql`${table.rating} BETWEEN ${sqlIntegerLiteral(REVIEW_RATING_BOUNDS.MIN)} AND ${sqlIntegerLiteral(REVIEW_RATING_BOUNDS.MAX)}`,
    ),
    check(
      'reviews_comment_length_chk',
      sql`${table.comment} IS NULL OR char_length(${table.comment}) <= ${sqlIntegerLiteral(REVIEW_FIELD_LENGTH.COMMENT)}`,
    ),
  ],
);
