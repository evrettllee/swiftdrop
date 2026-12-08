import { sql } from 'drizzle-orm';
import { check, index, integer, pgEnum, pgTable, timestamp, varchar } from 'drizzle-orm/pg-core';
import { TOKEN_KIND, TOKEN_KIND_VALUES } from '@/common/enums/token-kind.enum';
import { sqlLiteral } from '../sql-literal';
import { users } from './users';
import {
  PERSON_FIELD_LENGTH,
  TOKEN_FIELD_LENGTH,
} from '@/common/constants/field-lengths.constants';

export const tokenKindEnum = pgEnum('token_kind', TOKEN_KIND_VALUES);

export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    resetTokenId: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer()
      .notNull()
      .references(() => users.userId),
    tokenHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).notNull().unique(),
    kind: tokenKindEnum().notNull().default(TOKEN_KIND.RESET),
    targetEmail: varchar({ length: PERSON_FIELD_LENGTH.EMAIL }),
    createdBy: integer().references(() => users.userId),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('password_reset_tokens_user_id_idx').on(table.userId),
    index('password_reset_tokens_active_idx')
      .on(table.userId, table.kind)
      .where(sql`${table.usedAt} IS NULL`),
    index('password_reset_tokens_expires_at_idx').on(table.expiresAt),
    check(
      'password_reset_tokens_recovery_email_check',
      sql`${table.kind}::text <> ${sqlLiteral(TOKEN_KIND.RECOVERY)} OR ${table.targetEmail} IS NOT NULL`,
    ),
  ],
);
