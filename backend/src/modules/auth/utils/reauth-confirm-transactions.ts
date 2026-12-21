import {
  BadRequestException,
  ForbiddenException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { ReauthOperation } from '@/common/enums/reauth-operation.enum';
import type { Transaction } from '@/database/database.module';
import {
  REAUTH_MAX_ATTEMPTS,
  REAUTH_MESSAGES,
  REAUTH_TOKEN_BYTES,
  REAUTH_TTL_MS,
} from '../constants/reauth.constants';
import type { ConfirmReauthDto } from '../dto/reauth.dto';
import { generateOpaqueToken, hashOpaqueToken } from './opaque-token';
import { computeReauthOtpDigest, verifyOtpDigest } from './otp';
import {
  incrementReauthFailedAttempts,
  lockLatestUnverifiedReauthChallenge,
  markReauthChallengeVerified,
} from './reauth-queries';
import { lockEligibleOAuthUser } from './reauth-eligibility';

export type ReauthConfirmOutcome =
  | { kind: 'verified'; grant: string; operation: ReauthOperation; expiresAt: Date }
  | { kind: 'missing_or_expired' }
  | { kind: 'session_mismatch' }
  | { kind: 'scope_mismatch' }
  | { kind: 'wrong_code'; attemptsLeft: number }
  | { kind: 'exhausted' };

async function evaluateReauthChallenge(
  tx: Transaction,
  challenge: NonNullable<Awaited<ReturnType<typeof lockLatestUnverifiedReauthChallenge>>>,
  params: {
    otpSecret: string;
    userId: number;
    sourceEmail: string;
    sessionHash: string;
    code: string;
    now: number;
  },
): Promise<ReauthConfirmOutcome> {
  const candidateDigest = computeReauthOtpDigest(params.otpSecret, {
    userId: params.userId,
    sourceEmail: params.sourceEmail,
    sessionHash: params.sessionHash,
    operation: challenge.operation,
    targetEmail: challenge.targetEmail,
    challengeSalt: challenge.challengeSalt,
    code: params.code,
  });

  if (!verifyOtpDigest(challenge.otpHash, candidateDigest)) {
    const nextAttempts = challenge.failedAttempts + 1;
    await incrementReauthFailedAttempts(tx, challenge.reauthTokenId, nextAttempts);

    return nextAttempts >= REAUTH_MAX_ATTEMPTS
      ? { kind: 'exhausted' }
      : { kind: 'wrong_code', attemptsLeft: REAUTH_MAX_ATTEMPTS - nextAttempts };
  }

  const grant = generateOpaqueToken(REAUTH_TOKEN_BYTES);
  const expiresAt = new Date(params.now + REAUTH_TTL_MS);
  await markReauthChallengeVerified(tx, {
    reauthTokenId: challenge.reauthTokenId,
    grantHash: hashOpaqueToken(grant),
    expiresAt,
  });

  return { kind: 'verified', grant, operation: challenge.operation, expiresAt };
}

export async function confirmReauthOtpInTx(
  tx: Transaction,
  params: {
    otpSecret: string;
    userId: number;
    authSessionId: string | undefined;
    dto: ConfirmReauthDto;
  },
): Promise<ReauthConfirmOutcome> {
  const { user, sessionHash } = await lockEligibleOAuthUser(
    tx,
    params.userId,
    params.authSessionId,
    params.dto.operation,
  );
  const challenge = await lockLatestUnverifiedReauthChallenge(tx, user.userId);
  const now = Date.now();

  if (!challenge || challenge.expiresAt.getTime() <= now || challenge.sourceEmail !== user.email) {
    return { kind: 'missing_or_expired' };
  }
  if (challenge.sessionHash !== sessionHash) {
    return { kind: 'session_mismatch' };
  }
  if (
    challenge.operation !== params.dto.operation ||
    challenge.targetEmail !== (params.dto.targetEmail ?? null)
  ) {
    return { kind: 'scope_mismatch' };
  }
  if (challenge.failedAttempts >= REAUTH_MAX_ATTEMPTS) {
    return { kind: 'exhausted' };
  }

  return evaluateReauthChallenge(tx, challenge, {
    otpSecret: params.otpSecret,
    userId: user.userId,
    sourceEmail: user.email,
    sessionHash,
    code: params.dto.code,
    now,
  });
}

export function reauthOutcomeError(outcome: Exclude<ReauthConfirmOutcome, { kind: 'verified' }>) {
  if (outcome.kind === 'session_mismatch') {
    return new ForbiddenException(REAUTH_MESSAGES.SESSION_MISMATCH);
  }
  if (outcome.kind === 'scope_mismatch') {
    return new ForbiddenException(REAUTH_MESSAGES.SCOPE_MISMATCH);
  }
  if (outcome.kind === 'wrong_code') {
    return new UnprocessableEntityException(REAUTH_MESSAGES.WRONG_CODE(outcome.attemptsLeft));
  }
  if (outcome.kind === 'exhausted') {
    return new ThrottlerException(REAUTH_MESSAGES.TOO_MANY_ATTEMPTS);
  }

  return new BadRequestException(REAUTH_MESSAGES.NO_ACTIVE_CHALLENGE);
}
