export const AUTH_API_PATHS = {
  LOGIN: '/auth/login',
  REGISTER: '/auth/register',
  REFRESH: '/auth/refresh',
  LOGOUT: '/auth/logout',
  ME: '/auth/me',
  GOOGLE: '/auth/google',
  YANDEX: '/auth/yandex',
  OAUTH_LINK_PENDING: '/auth/oauth/link/pending',
  OAUTH_LINK_CONSENT: '/auth/oauth/link/consent',
  OAUTH_LINK_OTP_REQUEST: '/auth/oauth/link/otp/request',
  OAUTH_LINK_OTP_CONFIRM: '/auth/oauth/link/otp/confirm',
  OAUTH_LINK_CANCEL: '/auth/oauth/link/cancel',
  FORGOT_PASSWORD: '/auth/forgot-password',
  EMAIL_VERIFICATION_CONFIRM: '/auth/email-verification/confirm',
  EMAIL_VERIFICATION_RESEND: '/auth/email-verification/resend',
  PASSWORD_LINKS: '/auth/password-links',
} as const;

export const OAUTH_LINK_ERROR_CODES = {
  PENDING_NOT_FOUND: 'OAUTH_LINK_PENDING_NOT_FOUND',
  PENDING_EXPIRED: 'OAUTH_LINK_PENDING_EXPIRED',
  OTP_REQUIRED: 'OAUTH_LINK_OTP_REQUIRED',
  INVALID_OTP: 'OAUTH_LINK_INVALID_OTP',
  TOO_MANY_ATTEMPTS: 'OAUTH_LINK_TOO_MANY_ATTEMPTS',
  RESEND_COOLDOWN: 'OAUTH_LINK_RESEND_COOLDOWN',
  EMAIL_NOT_VERIFIED: 'OAUTH_LINK_EMAIL_NOT_VERIFIED',
  METHOD_MISMATCH: 'OAUTH_LINK_METHOD_MISMATCH',
  PROVIDER_CONFLICT: 'OAUTH_LINK_PROVIDER_CONFLICT',
  ALREADY_LINKED: 'OAUTH_LINK_ALREADY_LINKED',
  SESSION_MISMATCH: 'OAUTH_LINK_SESSION_MISMATCH',
  INELIGIBLE_ROLE: 'OAUTH_LINK_INELIGIBLE_ROLE',
  LAST_METHOD: 'OAUTH_LINK_LAST_METHOD',
} as const;

// Session
export const REFRESH_PATH = AUTH_API_PATHS.REFRESH;
// A 401 on these paths is a real answer, not an expired session, so it is never retried.
export const NO_RETRY_PATHS: string[] = [
  AUTH_API_PATHS.LOGIN,
  AUTH_API_PATHS.REGISTER,
  AUTH_API_PATHS.REFRESH,
  AUTH_API_PATHS.LOGOUT,
];
