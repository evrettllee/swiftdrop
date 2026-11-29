import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { eq, sql } from 'drizzle-orm';
import {
  EMAIL_VERIFICATION_PURPOSE,
  type EmailVerificationPurpose,
} from '@/common/enums/email-verification-purpose.enum';
import type { Transaction } from '@/database/database.module';
import { users } from '@/database/schema';
import {
  EMAIL_VERIFICATION_MAX_ATTEMPTS,
  EMAIL_VERIFICATION_MESSAGES,
  EMAIL_VERIFICATION_OUTCOME,
} from '../constants/email-verification.constants';
import type {
  EmailVerificationConfirmOutcome,
  EmailVerificationRecipient,
  LockedOtpChallenge,
} from '../types/email-verification.types';
import {
  hasRecentVerificationToken,
  incrementOtpFailedAttempts,
  invalidateVerificationTokens,
  lockLatestActiveOtpChallenge,
  lockUserForVerification,
} from './email-verification-queries';
import { computeOtpDigest, verifyOtpDigest } from './otp';

export async function lockEligibleResendRecipient(
  tx: Transaction,
  userId: number,
): Promise<EmailVerificationRecipient> {
  const user = await lockUserForVerification(tx, userId);

  if (!user || user.deletedAt !== null || user.isBlocked) {
    throw new ForbiddenException(EMAIL_VERIFICATION_MESSAGES.USER_UNAVAILABLE);
  }
  if (user.emailVerifiedAt !== null) {
    throw new ConflictException(EMAIL_VERIFICATION_MESSAGES.ALREADY_VERIFIED);
  }
  if (await hasRecentVerificationToken(tx, userId, EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL)) {
    throw new ThrottlerException(EMAIL_VERIFICATION_MESSAGES.RESEND_COOLDOWN);
  }

  return { userId: user.userId, email: user.email, firstName: user.firstName };
}

function isUsableChallenge(
  challenge: LockedOtpChallenge | undefined,
  now: Date,
  expectedTargetEmail?: string,
): challenge is LockedOtpChallenge & { targetEmail: string; challengeSalt: string } {
  return (
    challenge !== undefined &&
    challenge.targetEmail !== null &&
    challenge.challengeSalt !== null &&
    (expectedTargetEmail === undefined || challenge.targetEmail === expectedTargetEmail) &&
    challenge.expiresAt.getTime() > now.getTime()
  );
}

export async function evaluateChallengeCode(
  tx: Transaction,
  challenge: LockedOtpChallenge & { targetEmail: string; challengeSalt: string },
  params: { userId: number; code: string; otpSecret: string },
): Promise<EmailVerificationConfirmOutcome> {
  if (challenge.failedAttempts >= EMAIL_VERIFICATION_MAX_ATTEMPTS) {
    return { kind: EMAIL_VERIFICATION_OUTCOME.EXHAUSTED };
  }

  const candidateDigest = computeOtpDigest(params.otpSecret, {
    userId: params.userId,
    purpose: challenge.purpose,
    targetEmail: challenge.targetEmail,
    challengeSalt: challenge.challengeSalt,
    code: params.code,
  });

  if (verifyOtpDigest(challenge.tokenHash, candidateDigest)) {
    return { kind: EMAIL_VERIFICATION_OUTCOME.VERIFIED };
  }

  const nextAttempts = challenge.failedAttempts + 1;
  await incrementOtpFailedAttempts(tx, challenge.verificationTokenId, nextAttempts);

  return nextAttempts >= EMAIL_VERIFICATION_MAX_ATTEMPTS
    ? { kind: EMAIL_VERIFICATION_OUTCOME.EXHAUSTED }
    : {
        kind: EMAIL_VERIFICATION_OUTCOME.WRONG_CODE,
        attemptsLeft: EMAIL_VERIFICATION_MAX_ATTEMPTS - nextAttempts,
      };
}

export async function confirmVerificationInTx(
  tx: Transaction,
  params: { userId: number; code: string; otpSecret: string },
): Promise<EmailVerificationConfirmOutcome> {
  const user = await lockUserForVerification(tx, params.userId);

  if (!user || user.deletedAt !== null || user.isBlocked) {
    return { kind: EMAIL_VERIFICATION_OUTCOME.USER_UNAVAILABLE };
  }
  if (user.emailVerifiedAt !== null) {
    return { kind: EMAIL_VERIFICATION_OUTCOME.ALREADY_VERIFIED };
  }

  const challenge = await lockLatestActiveOtpChallenge(
    tx,
    params.userId,
    EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
  );

  if (!isUsableChallenge(challenge, new Date(), user.email)) {
    return { kind: EMAIL_VERIFICATION_OUTCOME.MISSING_OR_EXPIRED };
  }

  const outcome = await evaluateChallengeCode(tx, challenge, params);

  if (outcome.kind === EMAIL_VERIFICATION_OUTCOME.VERIFIED) {
    await tx
      .update(users)
      .set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` })
      .where(eq(users.userId, user.userId));
    await invalidateVerificationTokens(tx, user.userId, EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL);
  }

  return outcome;
}

export async function confirmPurposeChallengeInTx(
  tx: Transaction,
  params: { userId: number; purpose: EmailVerificationPurpose; code: string; otpSecret: string },
): Promise<{ outcome: EmailVerificationConfirmOutcome; targetEmail: string | null }> {
  const challenge = await lockLatestActiveOtpChallenge(tx, params.userId, params.purpose);

  if (!isUsableChallenge(challenge, new Date())) {
    return { outcome: { kind: EMAIL_VERIFICATION_OUTCOME.MISSING_OR_EXPIRED }, targetEmail: null };
  }

  const outcome = await evaluateChallengeCode(tx, challenge, params);

  return {
    outcome,
    targetEmail:
      outcome.kind === EMAIL_VERIFICATION_OUTCOME.VERIFIED ? challenge.targetEmail : null,
  };
}
