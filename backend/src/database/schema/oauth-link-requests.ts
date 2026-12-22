import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, smallint, timestamp, varchar } from 'drizzle-orm/pg-core';
import {
  OAUTH_ACCOUNT_FIELD_LENGTH,
  PERSON_FIELD_LENGTH,
  TOKEN_FIELD_LENGTH,
} from '@/common/constants/field-lengths.constants';
import { oauthProviderEnum } from './user-oauth-accounts';
import { users } from './users';

const CONFIRMATION_METHOD_MAX_LENGTH = 24;
const DEFAULT_CONFIRMATION_METHOD = 'otp';

export const oauthLinkRequests = pgTable(
  'oauth_link_requests',
  {
    linkRequestId: integer().primaryKey().generatedAlwaysAsIdentity(),
    tokenHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).notNull().unique(),
    browserBindingHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).notNull(),
    userId: integer()
      .notNull()
      .references(() => users.userId),
    provider: oauthProviderEnum().notNull(),
    providerUserId: varchar({ length: OAUTH_ACCOUNT_FIELD_LENGTH.PROVIDER_USER_ID }).notNull(),
    sourceEmail: varchar({ length: PERSON_FIELD_LENGTH.EMAIL }).notNull(),
    confirmationMethod: varchar({ length: CONFIRMATION_METHOD_MAX_LENGTH })
      .notNull()
      .default(DEFAULT_CONFIRMATION_METHOD),
    otpHash: varchar({ length: TOKEN_FIELD_LENGTH.HASH }).unique(),
    challengeSalt: varchar({ length: TOKEN_FIELD_LENGTH.OTP_SALT }),
    otpSentAt: timestamp({ withTimezone: true }),
    failedAttempts: smallint().notNull().default(0),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    consumedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('oauth_link_requests_active_user_idx')
      .on(table.userId)
      .where(sql`${table.consumedAt} IS NULL`),
    index('oauth_link_requests_expires_at_idx').on(table.expiresAt),
    check('oauth_link_requests_failed_attempts_check', sql`${table.failedAttempts} >= 0`),
  ],
);
