import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { and, count, desc, eq, ne, sql } from 'drizzle-orm';
import {
  ADDRESSES_ONE_DEFAULT_PER_USER_INDEX,
  ROW_LOCK_NO_KEY_UPDATE,
  ROW_LOCK_UPDATE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { ROLE } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import { addresses, roles, users } from '@/database/schema';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';
import { ADDRESSES_MESSAGES } from '../constants/addresses.constants';

type AddressWriteFields = {
  label: string | null;
  city: string;
  street: string;
  house: string;
  apartment: string | null;
  latitude: number;
  longitude: number;
  isDefault: boolean;
};

function rethrowDefaultConflict(error: unknown): never {
  if (getUniqueViolationConstraint(error) === ADDRESSES_ONE_DEFAULT_PER_USER_INDEX) {
    throw new ConflictException(ADDRESSES_MESSAGES.DEFAULT_CONFLICT);
  }

  throw error;
}

export async function lockActiveClientForAddresses(
  tx: Transaction,
  clientId: number,
): Promise<void> {
  const [user] = await tx
    .select({ isBlocked: users.isBlocked, deletedAt: users.deletedAt, roleName: roles.name })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .where(eq(users.userId, clientId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_NO_KEY_UPDATE, { of: users });

  if (!user || user.isBlocked || user.deletedAt !== null || user.roleName !== ROLE.CLIENT) {
    throw new UnauthorizedException(AUTH_ERROR_MESSAGES.UNAUTHORIZED);
  }
}

export function listClientSavedAddresses(executor: Database | Transaction, clientId: number) {
  return executor
    .select()
    .from(addresses)
    .where(eq(addresses.userId, clientId))
    .orderBy(desc(addresses.isDefault), desc(addresses.updatedAt), desc(addresses.addressId));
}

export async function countClientSavedAddresses(
  tx: Transaction,
  clientId: number,
): Promise<number> {
  const [row] = await tx
    .select({ total: count() })
    .from(addresses)
    .where(eq(addresses.userId, clientId));

  return Number(row?.total ?? 0);
}

export async function lockClientSavedAddress(tx: Transaction, clientId: number, addressId: number) {
  const [row] = await tx
    .select()
    .from(addresses)
    .where(and(eq(addresses.addressId, addressId), eq(addresses.userId, clientId)))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE, { of: addresses });

  return row;
}

export async function clearDefaultSavedAddress(
  tx: Transaction,
  clientId: number,
  excludeAddressId?: number,
): Promise<void> {
  const baseCondition = and(eq(addresses.userId, clientId), eq(addresses.isDefault, true));
  const condition =
    excludeAddressId === undefined
      ? baseCondition
      : and(baseCondition, ne(addresses.addressId, excludeAddressId));

  await tx
    .update(addresses)
    .set({ isDefault: false, updatedAt: sql`clock_timestamp()` })
    .where(condition);
}

export async function insertSavedAddressRow(
  tx: Transaction,
  clientId: number,
  values: AddressWriteFields,
) {
  try {
    const [inserted] = await tx
      .insert(addresses)
      .values({ userId: clientId, ...values })
      .returning();

    return inserted;
  } catch (error) {
    rethrowDefaultConflict(error);
  }
}

export async function updateSavedAddressRow(
  tx: Transaction,
  clientId: number,
  addressId: number,
  values: AddressWriteFields,
) {
  try {
    const [saved] = await tx
      .update(addresses)
      .set({ ...values, updatedAt: sql`clock_timestamp()` })
      .where(and(eq(addresses.addressId, addressId), eq(addresses.userId, clientId)))
      .returning();

    return saved;
  } catch (error) {
    rethrowDefaultConflict(error);
  }
}
