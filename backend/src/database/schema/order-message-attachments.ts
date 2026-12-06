import { sql } from 'drizzle-orm';
import { check, integer, pgTable, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';
import { ORDER_MESSAGE_ATTACHMENTS_MESSAGE_POSITION_INDEX } from '@/common/constants/database.constants';
import {
  ORDER_ATTACHMENT_FIELD_LENGTH,
  ORDER_ATTACHMENT_POSITION_BOUNDS,
} from '@/common/constants/field-lengths.constants';
import { sqlIntegerLiteral } from '../sql-literal';
import { messages } from './messages';

export const orderMessageAttachments = pgTable(
  'order_message_attachments',
  {
    attachmentId: integer().primaryKey().generatedAlwaysAsIdentity(),
    messageId: integer()
      .notNull()
      .references(() => messages.messageId, { onDelete: 'cascade' }),
    position: integer().notNull(),
    objectKey: varchar({ length: ORDER_ATTACHMENT_FIELD_LENGTH.OBJECT_KEY }).notNull().unique(),
    mimeType: varchar({ length: ORDER_ATTACHMENT_FIELD_LENGTH.MIME_TYPE }).notNull(),
    sizeBytes: integer(),
    width: integer(),
    height: integer(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex(ORDER_MESSAGE_ATTACHMENTS_MESSAGE_POSITION_INDEX).on(
      table.messageId,
      table.position,
    ),
    check(
      'order_message_attachments_position_check',
      sql`${table.position} BETWEEN ${sqlIntegerLiteral(ORDER_ATTACHMENT_POSITION_BOUNDS.MIN)} AND ${sqlIntegerLiteral(ORDER_ATTACHMENT_POSITION_BOUNDS.MAX)}`,
    ),
    check(
      'order_message_attachments_size_bytes_positive_check',
      sql`${table.sizeBytes} IS NULL OR ${table.sizeBytes} > 0`,
    ),
    check(
      'order_message_attachments_width_positive_check',
      sql`${table.width} IS NULL OR ${table.width} > 0`,
    ),
    check(
      'order_message_attachments_height_positive_check',
      sql`${table.height} IS NULL OR ${table.height} > 0`,
    ),
  ],
);
