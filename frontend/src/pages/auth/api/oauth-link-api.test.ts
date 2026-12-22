import { expect, test } from '@playwright/test';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_PROVIDER,
  otpRequestResponseSchema,
  pendingOAuthLinkSchema,
} from './oauth-link-api';

test('should parse pending oauth link responses for every active confirmation method', () => {
  for (const method of Object.values(OAUTH_LINK_CONFIRMATION_METHOD)) {
    const parsed = pendingOAuthLinkSchema.parse({
      provider: OAUTH_PROVIDER.GOOGLE,
      confirmationMethod: method,
      maskedEmail: 'm***a@gmail.com',
      expiresAt: '2026-12-18T12:10:00.000Z',
      otpSent: method === OAUTH_LINK_CONFIRMATION_METHOD.OTP,
      otpSentAt: method === OAUTH_LINK_CONFIRMATION_METHOD.OTP ? '2026-12-18T12:00:00.000Z' : null,
      resendAvailableAt:
        method === OAUTH_LINK_CONFIRMATION_METHOD.OTP ? '2026-12-18T12:01:00.000Z' : null,
      otpDeliveryFailed: false,
    });
    expect(parsed.confirmationMethod).toBe(method);
    expect(parsed.expiresAt).toBeInstanceOf(Date);
    expect(parsed.maskedEmail).toBe('m***a@gmail.com');
  }
});

test('should reject removed consent confirmation method in pending payload', () => {
  const result = pendingOAuthLinkSchema.safeParse({
    provider: OAUTH_PROVIDER.GOOGLE,
    confirmationMethod: 'consent',
    maskedEmail: 'm***a@gmail.com',
    expiresAt: '2026-12-18T12:10:00.000Z',
    otpSent: false,
    otpSentAt: null,
    resendAvailableAt: null,
    otpDeliveryFailed: false,
  });
  expect(result.success).toBe(false);
});

test('should parse otp request response with cooldown timestamps', () => {
  const parsed = otpRequestResponseSchema.parse({
    message: 'Код подтверждения отправлен',
    expiresAt: '2026-12-18T12:10:00.000Z',
    otpSentAt: '2026-12-18T12:01:00.000Z',
    resendAvailableAt: '2026-12-18T12:02:00.000Z',
  });
  expect(parsed.otpSentAt).toBeInstanceOf(Date);
  expect(parsed.resendAvailableAt).toBeInstanceOf(Date);
});
