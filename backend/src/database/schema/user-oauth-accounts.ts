import { index, integer, pgEnum, pgTable, timestamp, unique, varchar } from 'drizzle-orm/pg-core';
import { OAUTH_PROVIDER_VALUES } from '@/common/enums/oauth-provider.enum';
import { users } from './users';
import { OAUTH_ACCOUNT_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import {
  USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE,
  USER_OAUTH_ACCOUNTS_USER_PROVIDER_UNIQUE,
} from '@/common/constants/database.constants';

export const oauthProviderEnum = pgEnum('oauth_provider', OAUTH_PROVIDER_VALUES);

export const userOauthAccounts = pgTable(
  'user_oauth_accounts',
  {
    oauthId: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer()
      .notNull()
      .references(() => users.userId),
    provider: oauthProviderEnum().notNull(),
    providerUserId: varchar({ length: OAUTH_ACCOUNT_FIELD_LENGTH.PROVIDER_USER_ID }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique(USER_OAUTH_ACCOUNTS_PROVIDER_USER_UNIQUE).on(table.provider, table.providerUserId),
    unique(USER_OAUTH_ACCOUNTS_USER_PROVIDER_UNIQUE).on(table.userId, table.provider),
    index('user_oauth_accounts_user_id_idx').on(table.userId),
  ],
);
