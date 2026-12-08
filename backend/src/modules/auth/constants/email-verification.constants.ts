import { MS_PER_MINUTE, MS_PER_SECOND } from '@/common/constants/time.constants';

export const EMAIL_VERIFICATION_OTP_LENGTH = 6;
export const EMAIL_VERIFICATION_OTP_RANGE = 10 ** EMAIL_VERIFICATION_OTP_LENGTH;
export const EMAIL_VERIFICATION_OTP_PAD = '0';
export const EMAIL_VERIFICATION_OTP_PATTERN = /^\d{6}$/;
export const EMAIL_VERIFICATION_OTP_SALT_BYTES = 16;
export const EMAIL_VERIFICATION_OTP_HMAC_ALGORITHM = 'sha256';
export const EMAIL_VERIFICATION_OTP_HMAC_ENCODING = 'hex';

export const EMAIL_VERIFICATION_TTL_MINUTES = 10;
export const EMAIL_VERIFICATION_TTL_MS = EMAIL_VERIFICATION_TTL_MINUTES * MS_PER_MINUTE;

export const EMAIL_VERIFICATION_MAX_ATTEMPTS = 5;

export const EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS = 60;
export const EMAIL_VERIFICATION_RESEND_COOLDOWN_MS =
  EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS * MS_PER_SECOND;

export const EMAIL_VERIFICATION_RESEND_USER_THROTTLE_LIMIT = 5;
export const EMAIL_VERIFICATION_RESEND_USER_THROTTLE_TTL_MS = 15 * MS_PER_MINUTE;

export const EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_LIMIT = 15;
export const EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_TTL_MS = 15 * MS_PER_MINUTE;

export const EMAIL_VERIFICATION_OUTCOME = {
  VERIFIED: 'verified',
  USER_UNAVAILABLE: 'user_unavailable',
  ALREADY_VERIFIED: 'already_verified',
  MISSING_OR_EXPIRED: 'missing_or_expired',
  EXHAUSTED: 'exhausted',
  WRONG_CODE: 'wrong_code',
} as const;

export const EMAIL_VERIFICATION_MESSAGES = {
  ALREADY_VERIFIED: 'Email уже подтверждён',
  RESEND_COOLDOWN: 'Код уже отправлен. Повторите попытку через минуту',
  RESEND_SUCCESS: 'Код подтверждения отправлен на email',
  VERIFIED_SUCCESS: 'Email подтверждён',
  DELIVERY_FAILED: 'Не удалось отправить код подтверждения. Попробуйте позже',
  USER_UNAVAILABLE: 'Аккаунт недоступен',
  CODE_FORMAT_INVALID: 'Введите 6-значный цифровой код',
  CODE_INVALID_OR_EXPIRED: 'Код подтверждения не найден или истёк. Запросите новый код',
  ATTEMPTS_EXHAUSTED: 'Превышено количество попыток. Запросите новый код',
  WRONG_CODE: (attemptsLeft: number) => `Неверный код. Осталось попыток: ${attemptsLeft}`,
} as const;

export const EMAIL_VERIFICATION_LOG_MESSAGES = {
  ISSUED: 'Email verification code issued',
  CONFIRMED: 'Email verification confirmed',
  REJECTED: 'Email verification code rejected',
  MAIL_FAILED: 'Email verification mail delivery failed',
} as const;
