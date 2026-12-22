import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/common/constants/time.constants';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { AUTH_ROUTES } from './routes.constants';

export const OAUTH_LINK_TOKEN_BYTES = 32;
export const OAUTH_LINK_ADVISORY_LOCK_NAMESPACE = 3781;
export const OAUTH_LINK_TTL_MINUTES = 10;
export const OAUTH_LINK_TTL_MS = OAUTH_LINK_TTL_MINUTES * MS_PER_MINUTE;
export const OAUTH_LINK_INIT_TTL_MS = 5 * MS_PER_MINUTE;
export const OAUTH_LINK_MAX_ATTEMPTS = 5;
export const OAUTH_LINK_RESEND_COOLDOWN_SECONDS = 60;
export const OAUTH_LINK_RESEND_COOLDOWN_MS = OAUTH_LINK_RESEND_COOLDOWN_SECONDS * MS_PER_SECOND;
export const OAUTH_LINK_EMAIL_THROTTLE_LIMIT = 5;
export const OAUTH_LINK_EMAIL_THROTTLE_TTL_MS = 15 * MS_PER_MINUTE;
export const OAUTH_LINK_EMAIL_THROTTLE = {
  keyPrefix: 'oauth-link:email:',
  ttlMs: OAUTH_LINK_EMAIL_THROTTLE_TTL_MS,
  limit: OAUTH_LINK_EMAIL_THROTTLE_LIMIT,
} as const;
export const OAUTH_LINK_OTP_DOMAIN = 'oauth-link-otp';

export const OAUTH_LINK_PENDING_COOKIE_NAME = 'oauth_link_pending';
export const OAUTH_LINK_PENDING_COOKIE_PATH = `/${GLOBAL_PREFIX}/${AUTH_ROUTES.BASE}/oauth/link`;
export const OAUTH_LINK_INIT_COOKIE_NAME = 'oauth_link_init';
export const OAUTH_LINK_INIT_COOKIE_PATH = `/${GLOBAL_PREFIX}/${AUTH_ROUTES.BASE}`;
export const OAUTH_LINK_COOKIE_SEPARATOR = '.';

export const OAUTH_STATE_INTENT = {
  LOGIN: 'login',
  LINK: 'link',
} as const;

export type OAuthStateIntent = (typeof OAUTH_STATE_INTENT)[keyof typeof OAUTH_STATE_INTENT];

export const OAUTH_LINK_CONFIRMATION_METHOD = {
  OTP: 'otp',
  VERIFY_EMAIL_FIRST: 'verify_email_first',
} as const;

export type OAuthLinkConfirmationMethod =
  (typeof OAUTH_LINK_CONFIRMATION_METHOD)[keyof typeof OAUTH_LINK_CONFIRMATION_METHOD];

export function isActiveOAuthLinkMethod(method: string): method is OAuthLinkConfirmationMethod {
  return (
    method === OAUTH_LINK_CONFIRMATION_METHOD.OTP ||
    method === OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST
  );
}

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

export const OAUTH_LINK_MESSAGES = {
  PENDING_NOT_FOUND: 'Запрос на привязку аккаунта не найден или уже завершён',
  PENDING_EXPIRED: 'Срок действия запроса на привязку истёк. Повторите вход через сервис',
  OTP_REQUIRED: 'Сначала запросите код подтверждения на email',
  INVALID_OTP: (attemptsLeft: number) =>
    `Неверный код подтверждения. Осталось попыток: ${attemptsLeft}`,
  TOO_MANY_ATTEMPTS: 'Превышено число попыток подтверждения. Повторите вход через сервис',
  RESEND_COOLDOWN: 'Запросить новый код можно через 60 секунд',
  EMAIL_NOT_VERIFIED: 'Сначала подтвердите email в настройках профиля после входа прежним способом',
  METHOD_MISMATCH: 'Выбранный способ подтверждения недоступен для этого запроса',
  PROVIDER_CONFLICT: 'Этот внешний аккаунт уже привязан к другому пользователю SwiftDrop',
  ALREADY_LINKED: 'Этот способ входа уже подключён к вашему аккаунту',
  SESSION_MISMATCH: 'Сессия изменилась или недействительна. Повторите операцию из профиля',
  INELIGIBLE_ROLE: 'Привязка внешних способов входа доступна только клиентам',
  LAST_METHOD:
    'Нельзя отключить последний способ входа. Сначала создайте пароль или подключите другой сервис',
  OTP_SENT: 'Код подтверждения отправлен на подтверждённый email аккаунта',
  OTP_DELIVERY_FAILED: 'Не удалось отправить код подтверждения, попробуйте позже',
} as const;

export const OAUTH_LINK_LOG_MESSAGES = {
  PENDING_CREATED: 'OAuth pending link request created',
  PENDING_COMPLETED: 'OAuth pending link completed',
  PENDING_CANCELLED: 'OAuth pending link cancelled',
  INITIAL_OTP_THROTTLED: 'OAuth link initial OTP delivery throttled',
  INITIAL_OTP_FAILED: 'OAuth link initial OTP delivery failed',
  PROFILE_LINKED: 'Profile OAuth provider linked',
  PROFILE_UNLINKED: 'Profile OAuth provider unlinked',
  PROFILE_LINK_REJECTED: 'Profile OAuth link rejected',
} as const;

export function buildAuthLinkRedirect(provider: OAuthProvider): string {
  return `/auth/link?provider=${provider}`;
}

export function buildProfileOAuthLinkedRedirect(provider: OAuthProvider): string {
  return `/profile?oauth_linked=${provider}`;
}

export function buildProfileOAuthErrorRedirect(code: string): string {
  return `/profile?oauth_link_error=${code}`;
}
