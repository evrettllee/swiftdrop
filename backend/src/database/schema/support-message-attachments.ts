import { sql } from 'drizzle-orm';
import { check, integer, pgTable, timestamp, uniqueIndex, varchar } from 'drizzle-orm/pg-core';
import { SUPPORT_MESSAGE_ATTACHMENTS_MESSAGE_POSITION_INDEX } from '@/common/constants/database.constants';
import {
  SUPPORT_ATTACHMENT_FIELD_LENGTH,
  SUPPORT_ATTACHMENT_POSITION_BOUNDS,
} from '@/common/constants/field-lengths.constants';
import { sqlIntegerLiteral } from '../sql-literal';
import { messages } from './messages';

export const supportMessageAttachments = pgTable(
  'support_message_attachments',
  {
    attachmentId: integer().primaryKey().generatedAlwaysAsIdentity(),
    messageId: integer()
      .notNull()
      .references(() => messages.messageId, { onDelete: 'cascade' }),
    position: integer().notNull(),
    objectKey: varchar({ length: SUPPORT_ATTACHMENT_FIELD_LENGTH.OBJECT_KEY }).notNull().unique(),
    mimeType: varchar({ length: SUPPORT_ATTACHMENT_FIELD_LENGTH.MIME_TYPE }).notNull(),
    sizeBytes: integer().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex(SUPPORT_MESSAGE_ATTACHMENTS_MESSAGE_POSITION_INDEX).on(
      table.messageId,
      table.position,
    ),
    check(
      'support_message_attachments_position_check',
      sql`${table.position} BETWEEN ${sqlIntegerLiteral(SUPPORT_ATTACHMENT_POSITION_BOUNDS.MIN)} AND ${sqlIntegerLiteral(SUPPORT_ATTACHMENT_POSITION_BOUNDS.MAX)}`,
    ),
    check('support_message_attachments_size_bytes_positive_check', sql`${table.sizeBytes} > 0`),
    check('support_message_attachments_width_positive_check', sql`${table.width} > 0`),
    check('support_message_attachments_height_positive_check', sql`${table.height} > 0`),
  ],
);
