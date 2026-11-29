import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import {
  EMAIL_VERIFICATION_PURPOSE,
  EMAIL_VERIFICATION_PURPOSE_VALUES,
} from '@/common/enums/email-verification-purpose.enum';
import { sqlLiteral } from '../sql-literal';
import { users } from './users';
import {
  PERSON_FIELD_LENGTH,
  TOKEN_FIELD_LENGTH,
} from '@/common/constants/field-lengths.constants';

export const emailVerificationPurposeEnum = pgEnum(
  'email_verification_purpose',
  EMAIL_VERIFICATION_PURPOSE_VALUES,
);

export const emailVerificationTokens = pgTable(
  'email_verification_tokens',
  {
    verificationTokenId: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer()
      .notNull()
      .references(() => users.userId),
    tokenHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).notNull().unique(),
    purpose: emailVerificationPurposeEnum()
      .notNull()
      .default(EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL),
    targetEmail: varchar({ length: PERSON_FIELD_LENGTH.EMAIL }),
    challengeSalt: varchar({ length: TOKEN_FIELD_LENGTH.OTP_SALT }),
    failedAttempts: smallint().notNull().default(0),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    usedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('email_verification_tokens_user_id_idx').on(table.userId),
    index('email_verification_tokens_active_idx')
      .on(table.userId, table.purpose)
      .where(sql`${table.usedAt} IS NULL`),
    index('email_verification_tokens_expires_at_idx').on(table.expiresAt),
    check(
      'email_verification_tokens_change_email_target_check',
      sql`${table.purpose} <> ${sqlLiteral(EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL)} OR ${table.targetEmail} IS NOT NULL`,
    ),
    check('email_verification_tokens_failed_attempts_check', sql`${table.failedAttempts} >= 0`),
  ],
);
