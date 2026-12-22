import { and, eq } from 'drizzle-orm';
import type { Database, Transaction } from '@/database/database.module';
import { oauthLinkRequests } from '@/database/schema';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MAX_ATTEMPTS,
  OAUTH_LINK_MESSAGES,
  OAUTH_LINK_RESEND_COOLDOWN_MS,
} from '../constants/oauth-link.constants';
import { assertVerifiedEmailUser, buildLinkBadRequest } from './oauth-link-cookie';
import {
  computeOAuthLinkOtpDigest,
  generateNumericOtp,
  generateOtpSalt,
  verifyOtpDigest,
} from './otp';
import { getOtpResendAvailableAt, recordFailedLinkAttemptInTx } from './oauth-link-queries';
import type { OAuthLinkRequestRow } from './oauth-link-transactions';

export type IssuedLinkOtp = {
  linkRequestId: number;
  otpHash: string;
  user: UserWithRole;
  code: string;
  expiresAt: Date;
  otpSentAt: Date;
  resendAvailableAt: Date;
};

export function assertOtpLinkMethod(row: OAuthLinkRequestRow, user: UserWithRole): void {
  assertVerifiedEmailUser(user);
  if (row.confirmationMethod !== OAUTH_LINK_CONFIRMATION_METHOD.OTP) {
    throw buildLinkBadRequest(
      OAUTH_LINK_ERROR_CODES.METHOD_MISMATCH,
      OAUTH_LINK_MESSAGES.METHOD_MISMATCH,
    );
  }
}

export async function consumeIfAttemptsExhausted(
  tx: Transaction,
  row: OAuthLinkRequestRow,
  now = new Date(),
): Promise<boolean> {
  if (row.failedAttempts < OAUTH_LINK_MAX_ATTEMPTS) return false;
  await tx
    .update(oauthLinkRequests)
    .set({ consumedAt: now })
    .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
  return true;
}

export async function saveNewLinkOtpInTx(
  tx: Transaction,
  row: OAuthLinkRequestRow,
  user: UserWithRole,
  otpSecret: string,
  now: Date,
): Promise<IssuedLinkOtp> {
  const code = generateNumericOtp();
  const challengeSalt = generateOtpSalt();
  const otpHash = computeOAuthLinkOtpDigest(otpSecret, {
    linkRequestId: row.linkRequestId,
    userId: user.userId,
    sourceEmail: user.email,
    challengeSalt,
    code,
  });
  await tx
    .update(oauthLinkRequests)
    .set({ otpHash, challengeSalt, otpSentAt: now })
    .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
  return {
    linkRequestId: row.linkRequestId,
    otpHash,
    user,
    code,
    expiresAt: row.expiresAt,
    otpSentAt: now,
    resendAvailableAt: new Date(now.getTime() + OAUTH_LINK_RESEND_COOLDOWN_MS),
  };
}

export async function assertOtpRequestReadyInTx(
  tx: Transaction,
  row: OAuthLinkRequestRow,
  user: UserWithRole,
  now: Date,
): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
  assertOtpLinkMethod(row, user);
  if (await consumeIfAttemptsExhausted(tx, row, now)) {
    return {
      ok: false,
      code: OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS,
      message: OAUTH_LINK_MESSAGES.TOO_MANY_ATTEMPTS,
    };
  }
  const resendAt = getOtpResendAvailableAt(row);
  if (resendAt !== null && now.getTime() < resendAt.getTime()) {
    throw buildLinkBadRequest(
      OAUTH_LINK_ERROR_CODES.RESEND_COOLDOWN,
      OAUTH_LINK_MESSAGES.RESEND_COOLDOWN,
    );
  }
  return { ok: true };
}

export async function clearFailedLinkOtpChallenge(
  db: Database,
  linkRequestId: number,
  otpHash: string,
): Promise<void> {
  await db
    .update(oauthLinkRequests)
    .set({ otpHash: null, challengeSalt: null })
    .where(
      and(
        eq(oauthLinkRequests.linkRequestId, linkRequestId),
        eq(oauthLinkRequests.otpHash, otpHash),
      ),
    );
}

export async function verifyLinkOtpOrRecordFailure(
  tx: Transaction,
  row: OAuthLinkRequestRow,
  user: UserWithRole,
  secret: string,
  code: string,
): Promise<{ matched: true } | { matched: false; code: string; attemptsLeft: number }> {
  assertOtpLinkMethod(row, user);
  if (await consumeIfAttemptsExhausted(tx, row)) {
    return { matched: false, code: OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS, attemptsLeft: 0 };
  }
  if (!row.otpHash || !row.challengeSalt) {
    throw buildLinkBadRequest(
      OAUTH_LINK_ERROR_CODES.OTP_REQUIRED,
      OAUTH_LINK_MESSAGES.OTP_REQUIRED,
    );
  }
  const digest = computeOAuthLinkOtpDigest(secret, {
    linkRequestId: row.linkRequestId,
    userId: user.userId,
    sourceEmail: user.email,
    challengeSalt: row.challengeSalt,
    code,
  });
  if (verifyOtpDigest(row.otpHash, digest)) {
    return { matched: true };
  }
  const failure = await recordFailedLinkAttemptInTx(tx, row, OAUTH_LINK_ERROR_CODES.INVALID_OTP);
  return { matched: false, code: failure.code, attemptsLeft: failure.attemptsLeft };
}
