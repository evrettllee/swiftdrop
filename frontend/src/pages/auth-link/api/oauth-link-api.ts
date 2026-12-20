import { z } from 'zod';
import { AUTH_API_PATHS, dateSchema, http, type HttpOptions } from '@/shared/api';
import { authResponseSchema, type AuthUser } from '@/shared/session';

export const OAUTH_PROVIDER = {
  GOOGLE: 'google',
  YANDEX: 'yandex',
} as const;

export type OAuthProvider = (typeof OAUTH_PROVIDER)[keyof typeof OAUTH_PROVIDER];

export const OAUTH_LINK_CONFIRMATION_METHOD = {
  CONSENT: 'consent',
  OTP: 'otp',
  VERIFY_EMAIL_FIRST: 'verify_email_first',
} as const;

export const pendingOAuthLinkSchema = z.object({
  provider: z.enum([OAUTH_PROVIDER.GOOGLE, OAUTH_PROVIDER.YANDEX]),
  confirmationMethod: z.enum([
    OAUTH_LINK_CONFIRMATION_METHOD.CONSENT,
    OAUTH_LINK_CONFIRMATION_METHOD.OTP,
    OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST,
  ]),
  expiresAt: dateSchema,
});

export type PendingOAuthLink = z.infer<typeof pendingOAuthLinkSchema>;

const otpRequestResponseSchema = z.object({
  message: z.string(),
  expiresAt: dateSchema,
});

export async function getPendingOAuthLink(options: HttpOptions = {}): Promise<PendingOAuthLink> {
  return pendingOAuthLinkSchema.parse(
    await http.get(AUTH_API_PATHS.OAUTH_LINK_PENDING, { ...options, skipAuthRetry: true }),
  );
}

export async function confirmOAuthLinkConsent(): Promise<AuthUser> {
  const response = authResponseSchema.parse(
    await http.post(AUTH_API_PATHS.OAUTH_LINK_CONSENT, undefined, { skipAuthRetry: true }),
  );
  return response.user;
}

export async function requestOAuthLinkOtp(): Promise<Date> {
  const response = otpRequestResponseSchema.parse(
    await http.post(AUTH_API_PATHS.OAUTH_LINK_OTP_REQUEST, undefined, { skipAuthRetry: true }),
  );
  return response.expiresAt;
}

export async function confirmOAuthLinkOtp(code: string): Promise<AuthUser> {
  const response = authResponseSchema.parse(
    await http.post(AUTH_API_PATHS.OAUTH_LINK_OTP_CONFIRM, { code }, { skipAuthRetry: true }),
  );
  return response.user;
}

export async function cancelOAuthLink(): Promise<void> {
  await http.post(AUTH_API_PATHS.OAUTH_LINK_CANCEL, undefined, { skipAuthRetry: true });
}
