import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/common/constants/time.constants';

export const REAUTH_GRANT_COOKIE_NAME = 'reauth_grant';
export const REAUTH_GRANT_COOKIE_PATH = `/${GLOBAL_PREFIX}/profile`;
export const REAUTH_TOKEN_BYTES = 32;
export const REAUTH_TTL_MINUTES = 10;
export const REAUTH_TTL_MS = REAUTH_TTL_MINUTES * MS_PER_MINUTE;
export const REAUTH_MAX_ATTEMPTS = 5;
export const REAUTH_RESEND_COOLDOWN_SECONDS = 60;
export const REAUTH_RESEND_COOLDOWN_MS = REAUTH_RESEND_COOLDOWN_SECONDS * MS_PER_SECOND;
export const REAUTH_OTP_DOMAIN = 'reauth-otp';

export const REAUTH_MESSAGES = {
  OPERATION_INVALID: 'Указана неподдерживаемая операция подтверждения',
  TARGET_EMAIL_REQUIRED: 'Укажите новый email для подтверждения смены адреса',
  TARGET_EMAIL_FORBIDDEN: 'Поле нового email не используется для выбранной операции',
  PASSWORD_ACCOUNT_FORBIDDEN: 'Для аккаунта с паролем используйте подтверждение текущим паролем',
  CURRENT_EMAIL_NOT_VERIFIED: 'Сначала подтвердите текущий email аккаунта',
  OAUTH_ACCOUNT_REQUIRED: 'Операция доступна только для аккаунтов со входом через OAuth без пароля',
  EMAIL_UNCHANGED: 'Новый email совпадает с текущим',
  INVALID_SESSION: 'Сессия недействительна для подтверждения операции',
  CODE_SENT: 'Код подтверждения личности отправлен на ваш текущий email',
  CONFIRMED: 'Личность подтверждена',
  DELIVERY_FAILED: 'Не удалось отправить код подтверждения личности, попробуйте позже',
  RESEND_COOLDOWN: 'Запросить новый код можно через 60 секунд',
  NO_ACTIVE_CHALLENGE: 'Запросите новый код подтверждения личности',
  SESSION_MISMATCH: 'Код подтверждения был запрошен в другой сессии',
  SCOPE_MISMATCH: 'Код подтверждения не соответствует выбранной операции',
  TOO_MANY_ATTEMPTS: 'Превышено число попыток. Запросите новый код подтверждения',
  WRONG_CODE: (attemptsLeft: number) =>
    `Неверный код подтверждения личности. Осталось попыток: ${attemptsLeft}`,
} as const;

export const REAUTH_LOG_MESSAGES = {
  CHALLENGE_ISSUED: 'Identity reauthentication OTP issued',
  CHALLENGE_CONFIRMED: 'Identity reauthentication confirmed',
  CHALLENGE_REJECTED: 'Identity reauthentication rejected',
  MAIL_FAILED: 'Identity reauthentication mail delivery failed',
} as const;
