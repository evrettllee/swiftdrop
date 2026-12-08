import { expect, test } from '@playwright/test';
import { ApiError, HTTP_STATUS } from '@/shared/api';
import { isSoundEnabled } from '@/shared/lib/sound';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import type { UserSettings } from '../api/user-settings-schemas';
import {
  CONFIGURABLE_NOTIFICATION_CATEGORY,
  SETTINGS_LOAD_STATUS,
} from '../config/settings-config';
import { resetUserSettingsStore, useUserSettingsStore } from './user-settings-store';

function makeUser(userId: number, role: (typeof ROLE)[keyof typeof ROLE] = ROLE.CLIENT) {
  return {
    userId,
    firstName: 'Анна',
    lastName: 'Тестова',
    email: `user-${userId}@example.com`,
    phone: '+375291234567',
    role,
    emailVerified: true,
    avatarUrl: null,
  };
}

const CLIENT_DEFAULTS: UserSettings = {
  notifications: { orders: true, payments: true, chat: true, support: true, security: true },
  soundEnabled: true,
};

test.beforeEach(() => {
  resetUserSettingsStore();
  useAuthStore.setState({
    user: makeUser(1, ROLE.CLIENT),
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 1,
    verificationCooldownUntilMs: null,
  });
});

test('should isolate settings between authenticated users and ignore stale load responses', async () => {
  let resolveFirst: (value: UserSettings) => void = () => {};
  const firstLoad = useUserSettingsStore.getState().loadWith(
    () =>
      new Promise<UserSettings>((resolve) => {
        resolveFirst = resolve;
      }),
  );

  useAuthStore.setState((state) => ({
    user: makeUser(2, ROLE.ADMIN),
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: state.sessionEpoch + 1,
  }));
  resetUserSettingsStore();

  resolveFirst(CLIENT_DEFAULTS);
  await firstLoad;
  expect(useUserSettingsStore.getState().settings).toBeNull();

  const adminSettings: UserSettings = { notifications: { security: true }, soundEnabled: false };
  await useUserSettingsStore.getState().loadWith(() => Promise.resolve(adminSettings));

  expect(useUserSettingsStore.getState().settings).toEqual(adminSettings);
  expect(useUserSettingsStore.getState().ownerUserId).toBe(2);
  expect(isSoundEnabled()).toBe(false);
});

test('should preserve previous saved state on update failure and ignore duplicate rapid clicks', async () => {
  await useUserSettingsStore.getState().loadWith(() => Promise.resolve(CLIENT_DEFAULTS));

  let calls = 0;
  let releaseSecond: (value: UserSettings) => void = () => {};
  const first = useUserSettingsStore
    .getState()
    .toggleCategory(CONFIGURABLE_NOTIFICATION_CATEGORY.CHAT, false, () => {
      calls += 1;
      return Promise.reject(new ApiError(HTTP_STATUS.SERVICE_UNAVAILABLE, 'Ошибка сети'));
    });
  const failed = await first;

  expect(failed.ok).toBe(false);
  expect(failed.errorMessage).toBe('Ошибка сети');
  expect(useUserSettingsStore.getState().settings).toEqual(CLIENT_DEFAULTS);

  const pendingToggle = useUserSettingsStore.getState().toggleSound(false, () => {
    calls += 1;
    return new Promise<UserSettings>((resolve) => {
      releaseSecond = resolve;
    });
  });
  await expect(
    useUserSettingsStore.getState().toggleSound(true, () => {
      calls += 1;
      return Promise.resolve(CLIENT_DEFAULTS);
    }),
  ).resolves.toEqual({ ok: false, errorMessage: null });

  expect(calls).toBe(2);
  releaseSecond({ ...CLIENT_DEFAULTS, soundEnabled: false });
  await pendingToggle;

  expect(useUserSettingsStore.getState().status).toBe(SETTINGS_LOAD_STATUS.READY);
  expect(useUserSettingsStore.getState().settings?.soundEnabled).toBe(false);
  expect(isSoundEnabled()).toBe(false);

  resetUserSettingsStore();
  expect(isSoundEnabled()).toBe(true);
});
