import { expect, test } from '@playwright/test';
import { ApiError } from '@/shared/api';
import { AUTH_STATUS } from './auth-status';
import { ROLE } from './auth-user';
import { useAuthStore } from './session-store';

const LOGOUT_FAILED_MESSAGE = 'Не удалось завершить сеанс на сервере';
const STATUS_INTERNAL_SERVER_ERROR = 500;
const STATUS_NO_CONTENT = 204;

function signedInUser(userId = 7) {
  return {
    userId,
    firstName: 'Анна',
    lastName: 'Тестова',
    email: 'anna@example.com',
    phone: '+375291234567',
    role: ROLE.CLIENT,
    emailVerified: true,
    avatarUrl: null,
  };
}

test('should preserve authenticated state when logout request fails', async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.setState({
    user: signedInUser(7),
    status: AUTH_STATUS.AUTHENTICATED,
    verificationCooldownUntilMs: null,
  });

  globalThis.fetch = async () =>
    new Response(JSON.stringify({ message: LOGOUT_FAILED_MESSAGE }), {
      status: STATUS_INTERNAL_SERVER_ERROR,
      headers: { 'Content-Type': 'application/json' },
    });

  try {
    await expect(useAuthStore.getState().signOut()).rejects.toBeInstanceOf(ApiError);
    expect(useAuthStore.getState().status).toBe(AUTH_STATUS.AUTHENTICATED);
    expect(useAuthStore.getState().user?.userId).toBe(7);
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.setState({
      user: null,
      status: AUTH_STATUS.GUEST,
      verificationCooldownUntilMs: null,
    });
  }
});

test('should transition to guest state when logout request succeeds', async () => {
  const originalFetch = globalThis.fetch;
  useAuthStore.setState({
    user: signedInUser(7),
    status: AUTH_STATUS.AUTHENTICATED,
    verificationCooldownUntilMs: null,
  });

  globalThis.fetch = async () => new Response(null, { status: STATUS_NO_CONTENT });

  try {
    await useAuthStore.getState().signOut();
    expect(useAuthStore.getState().status).toBe(AUTH_STATUS.GUEST);
    expect(useAuthStore.getState().user).toBeNull();
  } finally {
    globalThis.fetch = originalFetch;
    useAuthStore.setState({
      user: null,
      status: AUTH_STATUS.GUEST,
      verificationCooldownUntilMs: null,
    });
  }
});
