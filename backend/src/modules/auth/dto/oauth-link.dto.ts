import { z } from 'zod';
import { otpCodeSchema } from './confirm-email-verification.dto';

export const confirmOAuthLinkOtpSchema = z.strictObject({
  code: otpCodeSchema,
});

export type ConfirmOAuthLinkOtpDto = z.infer<typeof confirmOAuthLinkOtpSchema>;

export const startProfileOAuthLinkSchema = z.strictObject({});

export type StartProfileOAuthLinkDto = z.infer<typeof startProfileOAuthLinkSchema>;

export const unlinkProfileOAuthSchema = z.strictObject({});

export type UnlinkProfileOAuthDto = z.infer<typeof unlinkProfileOAuthSchema>;
