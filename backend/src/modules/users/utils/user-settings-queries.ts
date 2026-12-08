import { UnauthorizedException } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import {
  ROW_LOCK_NO_KEY_UPDATE,
  ROW_LOCK_UPDATE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import type { RoleName } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import { roles, userSettings, users } from '@/database/schema';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';
import type { ConfigurableCategoriesPatch } from '../types/user-settings.types';

export type ActiveUserSettingsRow = {
  userId: number;
  roleName: RoleName;
  notificationCategories: unknown;
  soundEnabled: boolean | null;
};

export type LockedUserRoleRow = {
  userId: number;
  roleName: RoleName;
};

export type LockedUserSettingsRow = {
  notificationCategories: unknown;
  soundEnabled: boolean;
};

export async function readActiveUserWithSettings(
  executor: Database | Transaction,
  userId: number,
): Promise<ActiveUserSettingsRow | null> {
  const [row] = await executor
    .select({
      userId: users.userId,
      roleName: roles.name,
      notificationCategories: userSettings.notificationCategories,
      soundEnabled: userSettings.soundEnabled,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .leftJoin(userSettings, eq(users.userId, userSettings.userId))
    .where(and(eq(users.userId, userId), isNull(users.deletedAt), eq(users.isBlocked, false)))
    .limit(SINGLE_ROW_LIMIT);

  return row ?? null;
}

export async function readActiveUsersWithSettingsBatch(
  executor: Database | Transaction,
  userIds: readonly number[],
): Promise<ActiveUserSettingsRow[]> {
  if (userIds.length === 0) {
    return [];
  }

  return executor
    .select({
      userId: users.userId,
      roleName: roles.name,
      notificationCategories: userSettings.notificationCategories,
      soundEnabled: userSettings.soundEnabled,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .leftJoin(userSettings, eq(users.userId, userSettings.userId))
    .where(
      and(inArray(users.userId, userIds), isNull(users.deletedAt), eq(users.isBlocked, false)),
    );
}

export async function lockActiveUserForSettings(
  tx: Transaction,
  userId: number,
): Promise<LockedUserRoleRow> {
  const [row] = await tx
    .select({
      userId: users.userId,
      roleName: roles.name,
      isBlocked: users.isBlocked,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .where(eq(users.userId, userId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_NO_KEY_UPDATE, { of: users });

  if (!row || row.isBlocked || row.deletedAt !== null) {
    throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
  }

  return { userId: row.userId, roleName: row.roleName };
}

export async function lockUserSettingsRow(
  tx: Transaction,
  userId: number,
): Promise<LockedUserSettingsRow | null> {
  const [row] = await tx
    .select({
      notificationCategories: userSettings.notificationCategories,
      soundEnabled: userSettings.soundEnabled,
    })
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE);

  return row ?? null;
}

export async function upsertUserSettings(
  tx: Transaction,
  userId: number,
  notificationCategories: ConfigurableCategoriesPatch,
  soundEnabled: boolean,
): Promise<LockedUserSettingsRow> {
  const [saved] = await tx
    .insert(userSettings)
    .values({ userId, notificationCategories, soundEnabled })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: {
        notificationCategories,
        soundEnabled,
        updatedAt: sql`now()`,
      },
    })
    .returning({
      notificationCategories: userSettings.notificationCategories,
      soundEnabled: userSettings.soundEnabled,
    });

  return saved;
}
