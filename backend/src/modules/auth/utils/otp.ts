import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { EmailVerificationPurpose } from '@/common/enums/email-verification-purpose.enum';
import {
  EMAIL_VERIFICATION_OTP_HMAC_ALGORITHM,
  EMAIL_VERIFICATION_OTP_HMAC_ENCODING,
  EMAIL_VERIFICATION_OTP_LENGTH,
  EMAIL_VERIFICATION_OTP_PAD,
  EMAIL_VERIFICATION_OTP_RANGE,
  EMAIL_VERIFICATION_OTP_SALT_BYTES,
} from '../constants/email-verification.constants';

export type OtpDigestInput = {
  userId: number;
  purpose: EmailVerificationPurpose;
  targetEmail: string;
  challengeSalt: string;
  code: string;
};

export function generateNumericOtp(): string {
  return randomInt(0, EMAIL_VERIFICATION_OTP_RANGE)
    .toString()
    .padStart(EMAIL_VERIFICATION_OTP_LENGTH, EMAIL_VERIFICATION_OTP_PAD);
}

export function generateOtpSalt(): string {
  return randomBytes(EMAIL_VERIFICATION_OTP_SALT_BYTES).toString(
    EMAIL_VERIFICATION_OTP_HMAC_ENCODING,
  );
}

export function computeOtpDigest(secret: string, input: OtpDigestInput): string {
  const payload = `${input.userId}:${input.purpose}:${input.targetEmail}:${input.challengeSalt}:${input.code}`;

  return createHmac(EMAIL_VERIFICATION_OTP_HMAC_ALGORITHM, secret)
    .update(payload)
    .digest(EMAIL_VERIFICATION_OTP_HMAC_ENCODING);
}

export function verifyOtpDigest(expectedHex: string, candidateHex: string): boolean {
  const expected = Buffer.from(expectedHex, EMAIL_VERIFICATION_OTP_HMAC_ENCODING);
  const candidate = Buffer.from(candidateHex, EMAIL_VERIFICATION_OTP_HMAC_ENCODING);

  if (expected.length === 0 || expected.length !== candidate.length) {
    return false;
  }

  return timingSafeEqual(expected, candidate);
}
