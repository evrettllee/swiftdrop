import type { EmailVerificationPurpose } from '@/common/enums/email-verification-purpose.enum';
import type { Transaction } from '@/database/database.module';
import { EMAIL_VERIFICATION_TTL_MS } from '../constants/email-verification.constants';
import type { IssuedEmailVerification } from '../types/email-verification.types';
import { insertVerificationChallenge } from './email-verification-queries';
import { computeOtpDigest, generateNumericOtp, generateOtpSalt } from './otp';

export async function issueOtpChallenge(
  tx: Transaction,
  params: {
    otpSecret: string;
    userId: number;
    targetEmail: string;
    purpose: EmailVerificationPurpose;
    expiresAt?: Date;
  },
): Promise<IssuedEmailVerification> {
  const code = generateNumericOtp();
  const challengeSalt = generateOtpSalt();
  const expiresAt = params.expiresAt ?? new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
  const tokenHash = computeOtpDigest(params.otpSecret, {
    userId: params.userId,
    purpose: params.purpose,
    targetEmail: params.targetEmail,
    challengeSalt,
    code,
  });

  await insertVerificationChallenge(tx, {
    userId: params.userId,
    purpose: params.purpose,
    targetEmail: params.targetEmail,
    challengeSalt,
    tokenHash,
    expiresAt,
  });

  return { code, expiresAt };
}
