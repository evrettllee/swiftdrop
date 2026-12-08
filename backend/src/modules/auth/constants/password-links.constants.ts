import { MS_PER_HOUR, MS_PER_MINUTE } from '@/common/constants/time.constants';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TOKEN_KIND, type TokenKind } from '@/common/enums/token-kind.enum';
import type { SecurityNotificationEventType } from '@/modules/notifications/utils/security-notification';

export const PASSWORD_LINK_TOKEN_BYTES = 32;
export const PASSWORD_LINK_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const PASSWORD_LINK_TOKEN_PARAM = 'token';

export const PASSWORD_LINK_TTL_HOURS = 72;
export const PASSWORD_RECOVERY_TTL_MINUTES = 30;

export const PASSWORD_LINK_TTL_MS: Record<TokenKind, number> = {
  [TOKEN_KIND.INVITE]: PASSWORD_LINK_TTL_HOURS * MS_PER_HOUR,
  [TOKEN_KIND.RESET]: PASSWORD_LINK_TTL_HOURS * MS_PER_HOUR,
  [TOKEN_KIND.RECOVERY]: PASSWORD_RECOVERY_TTL_MINUTES * MS_PER_MINUTE,
};

export const PASSWORD_LINK_SECURITY_EVENTS: Partial<
  Record<TokenKind, SecurityNotificationEventType>
> = {
  [TOKEN_KIND.RECOVERY]: NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RECOVERED,
  [TOKEN_KIND.RESET]: NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RESET_COMPLETED,
};

export const PASSWORD_LINK_ROLES = [ROLE.CLIENT, ROLE.COURIER, ROLE.MANAGER] as const;

export type PasswordLinkRole = (typeof PASSWORD_LINK_ROLES)[number];

export const PASSWORD_LINK_INVALID_MESSAGE = 'Ссылка недействительна';

export const FORGOT_PASSWORD_EMAIL_THROTTLE_LIMIT = 3;
export const FORGOT_PASSWORD_EMAIL_THROTTLE_TTL_MS = 5 * MS_PER_MINUTE;
export const PASSWORD_RECOVERY_QUEUE_CAPACITY = 100;
export const PASSWORD_RECOVERY_CONCURRENCY = 2;
export const PASSWORD_RECOVERY_SMTP_TIMEOUT_MS = 10_000;
export const FORGOT_PASSWORD_RESPONSE_MESSAGE =
  'Если аккаунт с таким email существует и может восстановить пароль, мы отправили письмо со ссылкой';

export const PASSWORD_LINK_LOG_MESSAGES = {
  ISSUED: 'Password link issued',
  USED: 'Password set through a link',
  REJECTED: 'Password link rejected',
  RECOVERY_MAIL_FAILED: 'Password recovery mail delivery failed',
  RECOVERY_QUEUE_SATURATED: 'Password recovery dispatcher queue saturated',
  RECOVERY_WORKER_FAILED: 'Password recovery background dispatch failed',
} as const;
