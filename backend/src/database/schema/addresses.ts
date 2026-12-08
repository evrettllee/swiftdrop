import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';
import { ADDRESSES_ONE_DEFAULT_PER_USER_INDEX } from '@/common/constants/database.constants';
import { ADDRESS_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { users } from './users';

export const addresses = pgTable(
  'addresses',
  {
    addressId: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer().references(() => users.userId),
    label: varchar({ length: ADDRESS_FIELD_LENGTH.LABEL }),
    city: varchar({ length: ADDRESS_FIELD_LENGTH.CITY }).notNull(),
    street: varchar({ length: ADDRESS_FIELD_LENGTH.STREET }).notNull(),
    house: varchar({ length: ADDRESS_FIELD_LENGTH.HOUSE }).notNull(),
    apartment: varchar({ length: ADDRESS_FIELD_LENGTH.APARTMENT }),
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    isDefault: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('addresses_user_id_idx').on(table.userId),
    uniqueIndex(ADDRESSES_ONE_DEFAULT_PER_USER_INDEX)
      .on(table.userId)
      .where(sql`${table.userId} IS NOT NULL AND ${table.isDefault} IS TRUE`),
    check(
      'addresses_default_requires_owner_check',
      sql`${table.userId} IS NOT NULL OR ${table.isDefault} IS FALSE`,
    ),
  ],
);
