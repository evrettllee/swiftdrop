import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { REAUTH_OPERATION, type ReauthOperation } from '@/common/enums/reauth-operation.enum';
import type { Transaction } from '@/database/database.module';
import { reauthTokens } from '@/database/schema';
import { REAUTH_RESEND_COOLDOWN_MS } from '../constants/reauth.constants';

export async function hasRecentReauthToken(tx: Transaction, userId: number): Promise<boolean> {
  const [recent] = await tx
    .select({ reauthTokenId: reauthTokens.reauthTokenId })
    .from(reauthTokens)
    .where(
      and(
        eq(reauthTokens.userId, userId),
        gt(
          reauthTokens.createdAt,
          sql`now() - (${REAUTH_RESEND_COOLDOWN_MS} * interval '1 millisecond')`,
        ),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return recent !== undefined;
}

export async function invalidateUserReauthTokens(tx: Transaction, userId: number): Promise<void> {
  await tx
    .update(reauthTokens)
    .set({ consumedAt: sql`coalesce(${reauthTokens.consumedAt}, now())` })
    .where(and(eq(reauthTokens.userId, userId), isNull(reauthTokens.consumedAt)));
}

export async function insertReauthChallenge(
  tx: Transaction,
  values: {
    userId: number;
    operation: ReauthOperation;
    sourceEmail: string;
    targetEmail: string | null;
    sessionHash: string;
    challengeSalt: string;
    otpHash: string;
    expiresAt: Date;
  },
): Promise<void> {
  await invalidateUserReauthTokens(tx, values.userId);
  await tx.insert(reauthTokens).values(values);
}

export async function lockLatestUnverifiedReauthChallenge(tx: Transaction, userId: number) {
  const [challenge] = await tx
    .select()
    .from(reauthTokens)
    .where(
      and(
        eq(reauthTokens.userId, userId),
        isNull(reauthTokens.verifiedAt),
        isNull(reauthTokens.consumedAt),
      ),
    )
    .orderBy(desc(reauthTokens.createdAt), desc(reauthTokens.reauthTokenId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE, { of: reauthTokens });

  return challenge;
}

export async function incrementReauthFailedAttempts(
  tx: Transaction,
  reauthTokenId: number,
  failedAttempts: number,
): Promise<void> {
  await tx
    .update(reauthTokens)
    .set({ failedAttempts })
    .where(eq(reauthTokens.reauthTokenId, reauthTokenId));
}

export async function markReauthChallengeVerified(
  tx: Transaction,
  params: { reauthTokenId: number; grantHash: string; expiresAt: Date },
): Promise<void> {
  await tx
    .update(reauthTokens)
    .set({
      verifiedAt: sql`now()`,
      grantHash: params.grantHash,
      expiresAt: params.expiresAt,
    })
    .where(eq(reauthTokens.reauthTokenId, params.reauthTokenId));
}

export async function consumeVerifiedReauthGrant(
  tx: Transaction,
  params: {
    userId: number;
    grantHash: string;
    sessionHash: string;
    sourceEmail: string;
    operation: ReauthOperation;
    targetEmail?: string;
  },
): Promise<boolean> {
  const targetCondition =
    params.operation === REAUTH_OPERATION.CHANGE_EMAIL && params.targetEmail !== undefined
      ? eq(reauthTokens.targetEmail, params.targetEmail)
      : isNull(reauthTokens.targetEmail);

  const [consumed] = await tx
    .update(reauthTokens)
    .set({ consumedAt: sql`clock_timestamp()` })
    .where(
      and(
        eq(reauthTokens.grantHash, params.grantHash),
        eq(reauthTokens.userId, params.userId),
        eq(reauthTokens.sessionHash, params.sessionHash),
        eq(reauthTokens.sourceEmail, params.sourceEmail),
        eq(reauthTokens.operation, params.operation),
        targetCondition,
        isNull(reauthTokens.consumedAt),
        sql`${reauthTokens.verifiedAt} IS NOT NULL`,
        gt(reauthTokens.expiresAt, sql`clock_timestamp()`),
      ),
    )
    .returning({ reauthTokenId: reauthTokens.reauthTokenId });

  return consumed !== undefined;
}
