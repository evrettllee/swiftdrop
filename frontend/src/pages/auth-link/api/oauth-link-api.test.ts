import { expect, test } from '@playwright/test';
import { resolveNotificationDestination } from '@/entities/notification';
import { notificationItemSchema } from '@/shared/api';
import { NOTIFICATION_CATEGORY, NOTIFICATION_EVENT_TYPE } from '@/shared/config/notifications';
import { APP_ROUTES } from '@/shared/routes';
import { ROLE } from '@/shared/session';
import {
  oauthLinkStartSchema,
  profileSchema,
  REAUTH_OPERATION,
} from '../../profile/api/profile-schemas';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_PROVIDER,
  pendingOAuthLinkSchema,
} from './oauth-link-api';

test('should parse pending oauth link responses for every confirmation method', () => {
  for (const method of Object.values(OAUTH_LINK_CONFIRMATION_METHOD)) {
    const parsed = pendingOAuthLinkSchema.parse({
      provider: OAUTH_PROVIDER.GOOGLE,
      confirmationMethod: method,
      expiresAt: '2026-12-18T12:00:00.000Z',
    });
    expect(parsed.confirmationMethod).toBe(method);
    expect(parsed.expiresAt).toBeInstanceOf(Date);
  }
});

test('should accept profile sign-in method fields and reject non-same-origin redirects', () => {
  const profile = profileSchema.parse({
    userId: 42,
    firstName: 'Анна',
    lastName: 'Смирнова',
    email: 'anna@example.com',
    phone: null,
    role: ROLE.CLIENT,
    avatarUrl: null,
    emailVerified: true,
    hasPassword: false,
    oauthProviders: [OAUTH_PROVIDER.GOOGLE],
    pendingEmailChange: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: null,
  });

  expect(profile.hasPassword).toBe(false);
  expect(profile.oauthProviders).toEqual([OAUTH_PROVIDER.GOOGLE]);
  expect(REAUTH_OPERATION.LINK_OAUTH).toBe('link_oauth');
  expect(REAUTH_OPERATION.UNLINK_OAUTH).toBe('unlink_oauth');

  expect(oauthLinkStartSchema.parse({ redirectUrl: '/api/auth/google/link' }).redirectUrl).toBe(
    '/api/auth/google/link',
  );
  expect(() => oauthLinkStartSchema.parse({ redirectUrl: 'https://evil.example/oauth' })).toThrow();
});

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
