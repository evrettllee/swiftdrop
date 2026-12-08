import { expect, test } from '@playwright/test';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import { bindToastToSession } from './toast-session';

function makeUser(userId: number) {
  return {
    userId,
    firstName: 'Анна',
    lastName: 'Клиент',
    email: `user${userId}@example.com`,
    phone: null,
    role: ROLE.CLIENT,
    emailVerified: true,
    avatarUrl: null,
  };
}

test('should clear active toast when session ends or switches user', () => {
  let clearCalls = 0;
  useAuthStore.setState({ user: makeUser(1), status: AUTH_STATUS.AUTHENTICATED });
  const stop = bindToastToSession(() => {
    clearCalls += 1;
  });

  try {
    useAuthStore.setState({ user: makeUser(1), status: AUTH_STATUS.AUTHENTICATED });
    expect(clearCalls).toBe(0);

    useAuthStore.setState({ user: makeUser(2), status: AUTH_STATUS.AUTHENTICATED });
    expect(clearCalls).toBe(1);

    useAuthStore.setState({ user: null, status: AUTH_STATUS.GUEST });
    expect(clearCalls).toBe(2);
  } finally {
    stop();
    useAuthStore.setState({ user: null, status: AUTH_STATUS.GUEST });
  }
});
