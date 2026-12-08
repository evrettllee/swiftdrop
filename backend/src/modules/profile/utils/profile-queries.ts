import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { and, asc, desc, eq, gt, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import {
  ROW_LOCK_NO_KEY_UPDATE,
  ROW_LOCK_UPDATE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import type { Database, Transaction } from '@/database/database.module';
import {
  emailVerificationTokens,
  roles,
  userAvatars,
  userOauthAccounts,
  users,
} from '@/database/schema';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';
import { USERS_CONSTRAINTS, USERS_ERROR_MESSAGES } from '@/modules/users/constants/users.constants';
import type { User } from '@/modules/users/types/users.types';
import type { ProfilePendingEmailChange, ProfileUserRecord } from '../types/profile.types';

export type ProfileLockStrength = typeof ROW_LOCK_NO_KEY_UPDATE | typeof ROW_LOCK_UPDATE;

export async function findActiveProfileRecord(
  executor: Database | Transaction,
  userId: number,
): Promise<ProfileUserRecord | null> {
  const [row] = await executor
    .select({ user: users, roleName: roles.name, avatarUpdatedAt: userAvatars.updatedAt })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
    .where(and(eq(users.userId, userId), isNull(users.deletedAt)))
    .limit(SINGLE_ROW_LIMIT);

  if (!row || row.user.isBlocked) {
    return null;
  }

  return { ...row.user, roleName: row.roleName, avatarUpdatedAt: row.avatarUpdatedAt ?? null };
}

export async function lockActiveProfileUser(
  tx: Transaction,
  userId: number,
  lock: ProfileLockStrength = ROW_LOCK_UPDATE,
): Promise<ProfileUserRecord> {
  const [row] = await tx
    .select({ user: users, roleName: roles.name, avatarUpdatedAt: userAvatars.updatedAt })
    .from(users)
    .innerJoin(roles, eq(users.roleId, roles.roleId))
    .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
    .where(eq(users.userId, userId))
    .limit(SINGLE_ROW_LIMIT)
    .for(lock, { of: users });

  if (!row || row.user.isBlocked || row.user.deletedAt !== null) {
    throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
  }

  return { ...row.user, roleName: row.roleName, avatarUpdatedAt: row.avatarUpdatedAt ?? null };
}

export async function readUserOAuthProviders(
  executor: Database | Transaction,
  userId: number,
): Promise<OAuthProvider[]> {
  const rows = await executor
    .select({ provider: userOauthAccounts.provider })
    .from(userOauthAccounts)
    .where(eq(userOauthAccounts.userId, userId))
    .orderBy(asc(userOauthAccounts.provider), asc(userOauthAccounts.oauthId));

  return rows.map((row) => row.provider);
}

export async function readPendingEmailChange(
  executor: Database | Transaction,
  userId: number,
): Promise<ProfilePendingEmailChange | null> {
  const [row] = await executor
    .select({
      targetEmail: emailVerificationTokens.targetEmail,
      expiresAt: emailVerificationTokens.expiresAt,
    })
    .from(emailVerificationTokens)
    .where(
      and(
        eq(emailVerificationTokens.userId, userId),
        eq(emailVerificationTokens.purpose, EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL),
        isNull(emailVerificationTokens.usedAt),
        isNotNull(emailVerificationTokens.challengeSalt),
        isNotNull(emailVerificationTokens.targetEmail),
        gt(emailVerificationTokens.expiresAt, sql`now()`),
      ),
    )
    .orderBy(
      desc(emailVerificationTokens.createdAt),
      desc(emailVerificationTokens.verificationTokenId),
    )
    .limit(SINGLE_ROW_LIMIT);

  if (!row || row.targetEmail === null) {
    return null;
  }

  return {
    targetEmail: row.targetEmail,
    expiresAt: row.expiresAt.toISOString(),
  };
}

export async function isEmailClaimedByAnotherActiveUser(
  tx: Transaction,
  email: string,
  excludeUserId: number,
): Promise<boolean> {
  const [existing] = await tx
    .select({ userId: users.userId })
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt), ne(users.userId, excludeUserId)))
    .limit(SINGLE_ROW_LIMIT);

  return existing !== undefined;
}

export async function updateEmailUniquely(
  tx: Transaction,
  userId: number,
  targetEmail: string,
  emailVerifiedAt: Date,
): Promise<User> {
  try {
    const [updated] = await tx
      .update(users)
      .set({ email: targetEmail, emailVerifiedAt })
      .where(eq(users.userId, userId))
      .returning();

    return updated;
  } catch (error) {
    if (getUniqueViolationConstraint(error) === USERS_CONSTRAINTS.EMAIL_UNIQUE) {
      throw new ConflictException(USERS_ERROR_MESSAGES.EMAIL_TAKEN);
    }

    throw error;
  }
}
