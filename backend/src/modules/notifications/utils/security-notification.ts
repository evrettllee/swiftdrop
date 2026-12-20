import { randomUUID } from 'node:crypto';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { NOTIFICATION_EVENT_TEMPLATES } from '../constants/notification-texts.constants';

const OAUTH_PROVIDER_NOTIFICATION_LABELS: Record<OAuthProvider, string> = {
  [OAUTH_PROVIDER.GOOGLE]: 'Google',
  [OAUTH_PROVIDER.YANDEX]: 'Яндекс',
};
import type { CreateNotificationInput } from '../types/notifications.types';

export type SecurityNotificationEventType =
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_CHANGED
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_INITIAL_PASSWORD_SET
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RECOVERED
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_PASSWORD_RESET_COMPLETED
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_VERIFIED
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_CHANGED
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_SESSIONS_REVOKED
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_ADMIN_PASSWORD_RESET
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_ADMIN_SESSIONS_REVOKED;

export type OAuthSecurityNotificationEventType =
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_LINKED
  | typeof NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_UNLINKED;

export function buildSecurityNotificationInput(
  userId: number,
  eventType: SecurityNotificationEventType,
  eventKeySuffix: string | number = randomUUID(),
): CreateNotificationInput {
  const template = NOTIFICATION_EVENT_TEMPLATES[eventType];

  return {
    userId,
    category: NOTIFICATION_CATEGORY.SECURITY,
    eventType,
    title: template.title,
    body: template.body,
    payload: {},
    eventKey: `${eventType}:${userId}:${eventKeySuffix}`,
  };
}

export function buildOAuthSecurityNotificationInput(
  userId: number,
  eventType: OAuthSecurityNotificationEventType,
  provider: OAuthProvider,
  eventKeySuffix: string | number = randomUUID(),
): CreateNotificationInput {
  const label = OAUTH_PROVIDER_NOTIFICATION_LABELS[provider];
  const isLinked = eventType === NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_LINKED;
  const title = isLinked ? `Подключён вход через ${label}` : `Отключён вход через ${label}`;
  const body = isLinked
    ? 'К вашему аккаунту подключён внешний способ входа'
    : 'От вашего аккаунта отключён внешний способ входа';

  return {
    userId,
    category: NOTIFICATION_CATEGORY.SECURITY,
    eventType,
    title,
    body,
    payload: {},
    eventKey: `${eventType}:${userId}:${provider}:${eventKeySuffix}`,
  };
}
