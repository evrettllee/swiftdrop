import type { Page } from '@playwright/test';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { USER_SETTINGS_API_PATHS } from '../../src/entities/user-setting';
import { NOTIFICATIONS_API_PATHS } from '../../src/shared/api/endpoints/notification';
import { AUTH_API_PATHS } from '../../src/shared/api/endpoints/auth';
import { API_BASE_PATH, HTTP_METHOD } from '../../src/shared/api/request-config';
import type { Role } from '../../src/shared/session/auth-user';
import { buildDefaultRoleSettings } from './settings';

export const STUB_EMAIL = 'stub-session@example.com';
const STUB_CREATED_AT = '2026-10-01T10:00:00.000Z';

export function buildStubProfile(role: Role, overrides: Record<string, unknown> = {}) {
  return {
    userId: 990007,
    firstName: 'Анна',
    lastName: 'Тестова',
    email: STUB_EMAIL,
    phone: null,
    role,
    avatarUrl: null,
    emailVerified: true,
    hasPassword: true,
    oauthProviders: [],
    pendingEmailChange: null,
    createdAt: STUB_CREATED_AT,
    lastLoginAt: null,
    ...overrides,
  };
}

export async function stubUnverifiedSession(
  page: Page,
  role: Role,
  phone = '+375291234567',
): Promise<void> {
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({
      json: {
        userId: 990007,
        firstName: 'Анна',
        lastName: 'Тестова',
        email: STUB_EMAIL,
        phone,
        role,
        emailVerified: false,
        avatarUrl: null,
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(role, { phone, emailVerified: false }) }),
  );
}

export async function stubSession(page: Page, role: Role): Promise<void> {
  await page.route(`**${API_BASE_PATH}${AUTH_API_PATHS.ME}`, (route) =>
    route.fulfill({
      json: {
        userId: 990007,
        firstName: 'Анна',
        lastName: 'Тестова',
        email: STUB_EMAIL,
        phone: null,
        role,
        emailVerified: true,
        avatarUrl: null,
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(role) }),
  );
  await page.route(`**${API_BASE_PATH}${USER_SETTINGS_API_PATHS.ROOT}`, (route) =>
    route.request().method() === HTTP_METHOD.GET
      ? route.fulfill({ json: buildDefaultRoleSettings(role) })
      : route.fallback(),
  );
  await page.route(`**${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.UNREAD_COUNT}`, (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await page.route(`**${API_BASE_PATH}${NOTIFICATIONS_API_PATHS.ROOT}?*`, (route) =>
    route.fulfill({ json: { items: [], nextCursor: null, total: 0 } }),
  );
}
