import { z } from 'zod';
import {
  EMAIL_VERIFICATION_MESSAGES,
  EMAIL_VERIFICATION_OTP_PATTERN,
} from '../constants/email-verification.constants';

export const confirmEmailVerificationSchema = z.strictObject({
  code: z
    .string({ error: EMAIL_VERIFICATION_MESSAGES.CODE_FORMAT_INVALID })
    .regex(EMAIL_VERIFICATION_OTP_PATTERN, {
      error: EMAIL_VERIFICATION_MESSAGES.CODE_FORMAT_INVALID,
    }),
});

export type ConfirmEmailVerificationDto = z.infer<typeof confirmEmailVerificationSchema>;
