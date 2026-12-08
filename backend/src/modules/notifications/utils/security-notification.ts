import { randomUUID } from 'node:crypto';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { NOTIFICATION_EVENT_TEMPLATES } from '../constants/notification-texts.constants';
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
