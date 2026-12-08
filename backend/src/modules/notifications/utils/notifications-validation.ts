import { InternalServerErrorException } from '@nestjs/common';
import { NOTIFICATION_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import {
  NOTIFICATION_CATEGORY,
  type NotificationCategory,
} from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE_VALUES } from '@/common/enums/notification-event-type.enum';
import type { EffectiveUserNotificationPreferences } from '@/modules/users/types/user-settings.types';
import { NOTIFICATIONS_MESSAGES } from '../constants/notifications.constants';
import type { CreateNotificationInput } from '../types/notifications.types';

export function validateNotificationInput(input: CreateNotificationInput): CreateNotificationInput {
  const title = input.title.trim();
  const body = input.body.trim();
  const rawEventType = input.eventType.trim();
  const eventKey = input.eventKey.trim();
  const eventType = NOTIFICATION_EVENT_TYPE_VALUES.find((value) => value === rawEventType);

  if (title.length === 0 || title.length > NOTIFICATION_FIELD_LENGTH.TITLE) {
    throw new InternalServerErrorException(NOTIFICATIONS_MESSAGES.INVALID_TITLE);
  }

  if (body.length === 0 || body.length > NOTIFICATION_FIELD_LENGTH.BODY) {
    throw new InternalServerErrorException(NOTIFICATIONS_MESSAGES.INVALID_BODY);
  }

  if (!eventType || eventType.length > NOTIFICATION_FIELD_LENGTH.EVENT_TYPE) {
    throw new InternalServerErrorException(NOTIFICATIONS_MESSAGES.INVALID_EVENT_TYPE);
  }

  if (eventKey.length === 0 || eventKey.length > NOTIFICATION_FIELD_LENGTH.EVENT_KEY) {
    throw new InternalServerErrorException(NOTIFICATIONS_MESSAGES.INVALID_EVENT_KEY);
  }

  return {
    ...input,
    title,
    body,
    eventType,
    eventKey,
    payload: input.payload ? { ...input.payload } : {},
  };
}

export function isRecipientAllowedForNotification(
  preferences: EffectiveUserNotificationPreferences | undefined,
  category: NotificationCategory,
): boolean {
  if (!preferences) {
    return false;
  }

  if (category === NOTIFICATION_CATEGORY.SECURITY) {
    return true;
  }

  return (
    Object.hasOwn(preferences.notifications, category) &&
    Reflect.get(preferences.notifications, category) === true
  );
}
