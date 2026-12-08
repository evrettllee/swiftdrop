import type { EmailVerificationPurpose } from '@/common/enums/email-verification-purpose.enum';
import { EMAIL_VERIFICATION_OUTCOME } from '../constants/email-verification.constants';

export type IssuedEmailVerification = { code: string; expiresAt: Date };

export type EmailVerificationRecipient = { userId: number; email: string; firstName: string };

export type EmailVerificationResendResult = { message: string };

export type EmailVerificationConfirmResult = {
  message: string;
  emailVerified: true;
};

export type EmailVerificationConfirmOutcome =
  | { kind: typeof EMAIL_VERIFICATION_OUTCOME.VERIFIED }
  | { kind: typeof EMAIL_VERIFICATION_OUTCOME.USER_UNAVAILABLE }
  | { kind: typeof EMAIL_VERIFICATION_OUTCOME.ALREADY_VERIFIED }
  | { kind: typeof EMAIL_VERIFICATION_OUTCOME.MISSING_OR_EXPIRED }
  | { kind: typeof EMAIL_VERIFICATION_OUTCOME.EXHAUSTED }
  | { kind: typeof EMAIL_VERIFICATION_OUTCOME.WRONG_CODE; attemptsLeft: number };

export type VerificationCandidateUser = {
  userId: number;
  email: string;
  firstName: string;
  emailVerifiedAt: Date | null;
  isBlocked: boolean;
  deletedAt: Date | null;
};

export type LockedOtpChallenge = {
  verificationTokenId: number;
  purpose: EmailVerificationPurpose;
  targetEmail: string | null;
  challengeSalt: string | null;
  tokenHash: string;
  failedAttempts: number;
  expiresAt: Date;
};
