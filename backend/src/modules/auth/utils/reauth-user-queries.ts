import { and, eq, isNull, ne } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { Transaction } from '@/database/database.module';
import { userOauthAccounts, users } from '@/database/schema';

export type ReauthUserSnapshot = {
  userId: number;
  email: string;
  firstName: string;
  passwordHash: string | null;
  emailVerifiedAt: Date | null;
  isBlocked: boolean;
  deletedAt: Date | null;
};

export async function lockActiveUserForReauth(
  tx: Transaction,
  userId: number,
): Promise<ReauthUserSnapshot | undefined> {
  const [user] = await tx
    .select({
      userId: users.userId,
      email: users.email,
      firstName: users.firstName,
      passwordHash: users.passwordHash,
      emailVerifiedAt: users.emailVerifiedAt,
      isBlocked: users.isBlocked,
      deletedAt: users.deletedAt,
    })
    .from(users)
    .where(eq(users.userId, userId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE, { of: users });

  return user;
}

export async function hasAnyUserOAuthAccount(tx: Transaction, userId: number): Promise<boolean> {
  const [row] = await tx
    .select({ oauthId: userOauthAccounts.oauthId })
    .from(userOauthAccounts)
    .where(eq(userOauthAccounts.userId, userId))
    .limit(SINGLE_ROW_LIMIT);

  return row !== undefined;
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
