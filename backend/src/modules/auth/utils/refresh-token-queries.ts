import { and, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import type { Database, Transaction } from '@/database/database.module';
import { emailVerificationTokens, reauthTokens, refreshTokens } from '@/database/schema';
import { REFRESH_REUSE_GRACE_MS } from '../constants/tokens.constants';

export type RefreshSessionOwner = {
  userId: number;
  sessionId: string | null;
};

export async function findRefreshTokenOwner(
  executor: Database | Transaction,
  tokenHash: string,
): Promise<RefreshSessionOwner | null> {
  const [row] = await executor
    .select({ userId: refreshTokens.userId, sessionId: refreshTokens.sessionId })
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT);

  return row ?? null;
}

export async function findRecentlyRotatedRefreshOwner(
  executor: Database | Transaction,
  tokenHash: string,
  now: Date,
): Promise<RefreshSessionOwner | null> {
  const graceStart = new Date(now.getTime() - REFRESH_REUSE_GRACE_MS);
  const [rotated] = await executor
    .select({ userId: refreshTokens.userId, sessionId: refreshTokens.sessionId })
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        gt(refreshTokens.rotatedAt, graceStart),
        gt(refreshTokens.expiresAt, now),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return rotated ?? null;
}

export async function findReusedRevokedRefreshOwner(
  executor: Database | Transaction,
  tokenHash: string,
): Promise<number | null> {
  const [reused] = await executor
    .select({ userId: refreshTokens.userId })
    .from(refreshTokens)
    .where(and(eq(refreshTokens.tokenHash, tokenHash), isNotNull(refreshTokens.revokedAt)))
    .limit(SINGLE_ROW_LIMIT);

  return reused?.userId ?? null;
}

export async function invalidateSessionAuthorizations(
  executor: Database | Transaction,
  userId: number,
  now: Date,
): Promise<void> {
  await executor
    .update(reauthTokens)
    .set({ consumedAt: sql`coalesce(${reauthTokens.consumedAt}, ${now})` })
    .where(and(eq(reauthTokens.userId, userId), isNull(reauthTokens.consumedAt)));

  await executor
    .update(emailVerificationTokens)
    .set({ usedAt: sql`coalesce(${emailVerificationTokens.usedAt}, ${now})` })
    .where(
      and(
        eq(emailVerificationTokens.userId, userId),
        eq(emailVerificationTokens.purpose, EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL),
        isNull(emailVerificationTokens.usedAt),
      ),
    );
}
