import { and, eq, gt, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { refreshTokens, users } from '@/database/schema';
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

export async function lockUserForSessionChange(tx: Transaction, userId: number): Promise<void> {
  await tx.execute(
    sql`SELECT ${users.userId} FROM ${users} WHERE ${users.userId} = ${userId} FOR NO KEY UPDATE`,
  );
}

export async function hasActiveRefreshSession(
  executor: Database | Transaction,
  userId: number,
  sessionId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const [row] = await executor
    .select({ tokenId: refreshTokens.tokenId })
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.userId, userId),
        eq(refreshTokens.sessionId, sessionId),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, now),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return row !== undefined;
}

export async function consumeActiveRefreshToken(
  executor: Database | Transaction,
  tokenHash: string,
  now: Date,
): Promise<RefreshSessionOwner | null> {
  const [consumed] = await executor
    .update(refreshTokens)
    .set({ revokedAt: now, rotatedAt: now })
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, now),
      ),
    )
    .returning({ userId: refreshTokens.userId, sessionId: refreshTokens.sessionId });

  return consumed ?? null;
}

export async function revokeRefreshSession(
  executor: Database | Transaction,
  tokenHash: string,
  owner: RefreshSessionOwner,
  now: Date,
): Promise<void> {
  const scope =
    owner.sessionId !== null
      ? and(eq(refreshTokens.userId, owner.userId), eq(refreshTokens.sessionId, owner.sessionId))
      : eq(refreshTokens.tokenHash, tokenHash);

  await executor
    .update(refreshTokens)
    .set({ revokedAt: sql`coalesce(${refreshTokens.revokedAt}, ${now})`, rotatedAt: null })
    .where(and(scope, or(isNull(refreshTokens.revokedAt), isNotNull(refreshTokens.rotatedAt))));
}

export async function deleteUserRefreshTokens(
  executor: Database | Transaction,
  userId: number,
): Promise<void> {
  await executor.delete(refreshTokens).where(eq(refreshTokens.userId, userId));
}

export async function revokeUserRefreshTokens(
  executor: Database | Transaction,
  userId: number,
  now: Date,
): Promise<void> {
  await executor
    .update(refreshTokens)
    .set({ revokedAt: sql`coalesce(${refreshTokens.revokedAt}, ${now})`, rotatedAt: null })
    .where(
      and(
        eq(refreshTokens.userId, userId),
        or(isNull(refreshTokens.revokedAt), isNotNull(refreshTokens.rotatedAt)),
      ),
    );
}

export async function consumeRecentlyRotatedRefreshOwner(
  executor: Database | Transaction,
  tokenHash: string,
  now: Date,
): Promise<RefreshSessionOwner | null> {
  const graceStart = new Date(now.getTime() - REFRESH_REUSE_GRACE_MS);
  const [rotated] = await executor
    .update(refreshTokens)
    .set({ rotatedAt: null })
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        gt(refreshTokens.rotatedAt, graceStart),
        gt(refreshTokens.expiresAt, now),
      ),
    )
    .returning({ userId: refreshTokens.userId, sessionId: refreshTokens.sessionId });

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
