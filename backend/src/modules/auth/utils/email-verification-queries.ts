import { and, desc, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import { ROW_LOCK_UPDATE, SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import {
  EMAIL_VERIFICATION_PURPOSE,
  type EmailVerificationPurpose,
} from '@/common/enums/email-verification-purpose.enum';
import type { Transaction } from '@/database/database.module';
import { emailVerificationTokens, users } from '@/database/schema';
import { EMAIL_VERIFICATION_RESEND_COOLDOWN_MS } from '../constants/email-verification.constants';
import type {
  LockedOtpChallenge,
  VerificationCandidateUser,
} from '../types/email-verification.types';

const NOW = sql`now()`;

export async function lockUserForVerification(
  tx: Transaction,
  userId: number,
): Promise<VerificationCandidateUser | undefined> {
  const [user] = await tx
    .select({
      userId: users.userId,
      email: users.email,
      firstName: users.firstName,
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

export async function hasRecentVerificationToken(
  tx: Transaction,
  userId: number,
  purpose: EmailVerificationPurpose = EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
): Promise<boolean> {
  const [recent] = await tx
    .select({ verificationTokenId: emailVerificationTokens.verificationTokenId })
    .from(emailVerificationTokens)
    .where(
      and(
        eq(emailVerificationTokens.userId, userId),
        eq(emailVerificationTokens.purpose, purpose),
        gt(
          emailVerificationTokens.createdAt,
          sql`now() - (${EMAIL_VERIFICATION_RESEND_COOLDOWN_MS} * interval '1 millisecond')`,
        ),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return recent !== undefined;
}

export async function lockLatestActiveOtpChallenge(
  tx: Transaction,
  userId: number,
  purpose: EmailVerificationPurpose,
): Promise<LockedOtpChallenge | undefined> {
  const [challenge] = await tx
    .select({
      verificationTokenId: emailVerificationTokens.verificationTokenId,
      purpose: emailVerificationTokens.purpose,
      targetEmail: emailVerificationTokens.targetEmail,
      challengeSalt: emailVerificationTokens.challengeSalt,
      tokenHash: emailVerificationTokens.tokenHash,
      failedAttempts: emailVerificationTokens.failedAttempts,
      expiresAt: emailVerificationTokens.expiresAt,
    })
    .from(emailVerificationTokens)
    .where(
      and(
        eq(emailVerificationTokens.userId, userId),
        eq(emailVerificationTokens.purpose, purpose),
        isNull(emailVerificationTokens.usedAt),
        isNotNull(emailVerificationTokens.challengeSalt),
      ),
    )
    .orderBy(
      desc(emailVerificationTokens.createdAt),
      desc(emailVerificationTokens.verificationTokenId),
    )
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_UPDATE, { of: emailVerificationTokens });

  return challenge;
}

export async function incrementOtpFailedAttempts(
  tx: Transaction,
  verificationTokenId: number,
  failedAttempts: number,
): Promise<void> {
  await tx
    .update(emailVerificationTokens)
    .set({ failedAttempts })
    .where(eq(emailVerificationTokens.verificationTokenId, verificationTokenId));
}

export async function invalidateVerificationTokens(
  tx: Transaction,
  userId: number,
  purpose?: EmailVerificationPurpose,
): Promise<void> {
  const condition =
    purpose === undefined
      ? and(eq(emailVerificationTokens.userId, userId), isNull(emailVerificationTokens.usedAt))
      : and(
          eq(emailVerificationTokens.userId, userId),
          eq(emailVerificationTokens.purpose, purpose),
          isNull(emailVerificationTokens.usedAt),
        );

  await tx.update(emailVerificationTokens).set({ usedAt: NOW }).where(condition);
}

export async function insertVerificationChallenge(
  tx: Transaction,
  values: {
    userId: number;
    purpose: EmailVerificationPurpose;
    targetEmail: string;
    challengeSalt: string;
    tokenHash: string;
    expiresAt: Date;
  },
): Promise<void> {
  await invalidateVerificationTokens(tx, values.userId, values.purpose);
  await tx.insert(emailVerificationTokens).values({
    ...values,
    failedAttempts: 0,
  });
}
