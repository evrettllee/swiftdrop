import { and, eq, gt, isNotNull } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { refreshTokens } from '@/database/schema';
import { REFRESH_REUSE_GRACE_MS } from '../constants/tokens.constants';

export async function findRefreshTokenOwner(
  executor: Database | Transaction,
  tokenHash: string,
): Promise<number | null> {
  const [row] = await executor
    .select({ userId: refreshTokens.userId })
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT);

  return row?.userId ?? null;
}

export async function findRecentlyRotatedRefreshOwner(
  executor: Database | Transaction,
  tokenHash: string,
  now: Date,
): Promise<number | null> {
  const graceStart = new Date(now.getTime() - REFRESH_REUSE_GRACE_MS);
  const [rotated] = await executor
    .select({ userId: refreshTokens.userId })
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.tokenHash, tokenHash),
        gt(refreshTokens.rotatedAt, graceStart),
        gt(refreshTokens.expiresAt, now),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return rotated?.userId ?? null;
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
