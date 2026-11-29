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
  PERSON_FIELD_LENGTH,
  TOKEN_FIELD_LENGTH,
} from '@/common/constants/field-lengths.constants';
import { REAUTH_OPERATION, REAUTH_OPERATION_VALUES } from '@/common/enums/reauth-operation.enum';
import { sqlLiteral } from '../sql-literal';
import { users } from './users';

export const reauthOperationEnum = pgEnum('reauth_operation', REAUTH_OPERATION_VALUES);

export const reauthTokens = pgTable(
  'reauth_tokens',
  {
    reauthTokenId: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer()
      .notNull()
      .references(() => users.userId),
    operation: reauthOperationEnum().notNull(),
    sourceEmail: varchar({ length: PERSON_FIELD_LENGTH.EMAIL }).notNull(),
    targetEmail: varchar({ length: PERSON_FIELD_LENGTH.EMAIL }),
    sessionHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).notNull(),
    challengeSalt: varchar({ length: TOKEN_FIELD_LENGTH.OTP_SALT }).notNull(),
    otpHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).notNull().unique(),
    failedAttempts: smallint().notNull().default(0),
    grantHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    verifiedAt: timestamp({ withTimezone: true }),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    consumedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index('reauth_tokens_active_user_idx')
      .on(table.userId)
      .where(sql`${table.consumedAt} IS NULL`),
    index('reauth_tokens_expires_at_idx').on(table.expiresAt),
    check(
      'reauth_tokens_change_email_target_check',
      sql`(${table.operation} <> ${sqlLiteral(REAUTH_OPERATION.CHANGE_EMAIL)} AND ${table.targetEmail} IS NULL) OR (${table.operation} = ${sqlLiteral(REAUTH_OPERATION.CHANGE_EMAIL)} AND ${table.targetEmail} IS NOT NULL)`,
    ),
    check('reauth_tokens_failed_attempts_check', sql`${table.failedAttempts} >= 0`),
  ],
);
