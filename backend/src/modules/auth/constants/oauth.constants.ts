import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { MS_PER_MINUTE, MS_PER_SECOND } from '@/common/constants/time.constants';
import { AUTH_ROUTES } from './routes.constants';
import { URL_SAFE_ENCODING } from './tokens.constants';

export const GOOGLE_STRATEGY_NAME = 'google';
export const GOOGLE_SCOPES = ['openid', 'email', 'profile'];
export const GOOGLE_GMAIL_DOMAIN_SUFFIX = '@gmail.com';
export const GOOGLE_HOSTED_DOMAIN_PREFIX = '@';

export const OAUTH_STATE_COOKIE_PREFIX = 'oauth_state_';
export const OAUTH_STATE_COOKIE_BASE_PATH = `/${GLOBAL_PREFIX}/${AUTH_ROUTES.BASE}`;
export const OAUTH_STATE_BYTES = 16;
export const OAUTH_STATE_ENCODING = URL_SAFE_ENCODING;
export const OAUTH_STATE_TTL_MINUTES = 10;
export const OAUTH_STATE_TTL_MS = OAUTH_STATE_TTL_MINUTES * MS_PER_MINUTE;

export const OAUTH_SUCCESS_REDIRECT = '/auth';
export const OAUTH_FAILURE_REDIRECT = '/auth?error=oauth_failed';
export const OAUTH_BLOCKED_REDIRECT = '/auth?error=account_blocked';
export const OAUTH_INVITE_PENDING_REDIRECT = '/auth?error=invite_pending';

export const OAUTH_ERROR_MESSAGES = {
  EMAIL_MISSING: 'Провайдер не передал email',
  EMAIL_NOT_VERIFIED: 'Email не подтверждён у провайдера',
  INVALID_STATE: 'Недействительный параметр state',
  INVITE_PENDING: 'Сначала создайте пароль по ссылке из письма',
  EXISTING_ACCOUNT_SIGN_IN: 'Аккаунт с этим email уже существует. Войдите прежним способом',
  LOGIN_FAILED: 'Не удалось войти через провайдера',
  UNKNOWN_ERROR: 'Неизвестная ошибка',
} as const;

export const YANDEX_STRATEGY_NAME = 'yandex';
export const YANDEX_AUTHORIZATION_URL = 'https://oauth.yandex.ru/authorize';
export const YANDEX_TOKEN_URL = 'https://oauth.yandex.ru/token';
export const YANDEX_PROFILE_URL = 'https://login.yandex.ru/info?format=json';
export const YANDEX_AUTH_HEADER_SCHEME = 'OAuth';
export const YANDEX_PROFILE_TIMEOUT_MS = 5 * MS_PER_SECOND;
export const YANDEX_USER_ID_MIN_LENGTH = 1;
