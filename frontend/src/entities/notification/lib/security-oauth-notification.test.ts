import { expect, test } from '@playwright/test';
import { notificationItemSchema } from '@/shared/api';
import { NOTIFICATION_CATEGORY, NOTIFICATION_EVENT_TYPE } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { ROLE } from '@/shared/session';
import { resolveNotificationDestination } from './notification-destination';

test('should parse security oauth notifications and route them to client profile', () => {
  for (const eventType of [
    NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_LINKED,
    NOTIFICATION_EVENT_TYPE.SECURITY_OAUTH_UNLINKED,
  ]) {
    const item = notificationItemSchema.parse({
      notificationId: 11,
      category: NOTIFICATION_CATEGORY.SECURITY,
      eventType,
      title: 'Подключён вход через Google',
      body: 'Google',
      payload: { section: 'security' },
      isRead: false,
      createdAt: '2026-12-18T12:00:00.000Z',
      readAt: null,
    });
    expect(item.eventType).toBe(eventType);
    expect(resolveNotificationDestination(item, ROLE.CLIENT)).toBe(APP_ROUTES.PROFILE);
  }
});
