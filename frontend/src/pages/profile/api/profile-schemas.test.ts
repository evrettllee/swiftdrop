import { expect, test } from '@playwright/test';
import { ROLE } from '@/shared/session';
import { oauthLinkStartSchema, profileSchema, REAUTH_OPERATION } from './profile-schemas';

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
    oauthProviders: ['google'],
    pendingEmailChange: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    lastLoginAt: null,
  });

  expect(profile.hasPassword).toBe(false);
  expect(profile.oauthProviders).toEqual(['google']);
  expect(REAUTH_OPERATION.LINK_OAUTH).toBe('link_oauth');
  expect(REAUTH_OPERATION.UNLINK_OAUTH).toBe('unlink_oauth');

  expect(oauthLinkStartSchema.parse({ redirectUrl: '/api/auth/google/link' }).redirectUrl).toBe(
    '/api/auth/google/link',
  );
  expect(() => oauthLinkStartSchema.parse({ redirectUrl: 'https://evil.example/oauth' })).toThrow();
});
