import { expect, test } from '@playwright/test';
import { ApiError } from '@/shared/api';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import { openLogoutConfirm, useLogoutConfirmStore } from './logout-confirm-store';

function signedInUser(userId = 10) {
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

test.beforeEach(() => {
  useLogoutConfirmStore.getState().reset();
  useAuthStore.setState({
    user: signedInUser(10),
    status: AUTH_STATUS.AUTHENTICATED,
    verificationCooldownUntilMs: null,
  });
});

test('should prevent duplicate opens while confirmation dialog is open', () => {
  openLogoutConfirm(null);
  expect(useLogoutConfirmStore.getState().isOpen).toBe(true);

  useLogoutConfirmStore.setState({ error: 'stale' });
  openLogoutConfirm(null);
  expect(useLogoutConfirmStore.getState().error).toBe('stale');
});

test('should keep dialog guarded during pending submit and prevent double signOut calls', async () => {
  let signOutCalls = 0;
  let resolveSignOut: () => void = () => {};
  const originalSignOut = useAuthStore.getState().signOut;

  useAuthStore.setState({
    signOut: () => {
      signOutCalls += 1;
      return new Promise<void>((resolve) => {
        resolveSignOut = resolve;
      });
    },
  });

  try {
    useLogoutConfirmStore.getState().open(null);
    const firstConfirm = useLogoutConfirmStore.getState().confirm();
    const duplicateConfirm = useLogoutConfirmStore.getState().confirm();
    expect(useLogoutConfirmStore.getState().isPending).toBe(true);

    useLogoutConfirmStore.getState().close();
    expect(useLogoutConfirmStore.getState().isOpen).toBe(true);
    expect(signOutCalls).toBe(1);

    resolveSignOut();
    await firstConfirm;
    await duplicateConfirm;
    expect(useLogoutConfirmStore.getState().isOpen).toBe(false);
    expect(useLogoutConfirmStore.getState().isPending).toBe(false);
  } finally {
    useAuthStore.setState({ signOut: originalSignOut });
  }
});

test('should reset stale confirmation state when session transitions to guest or another user', () => {
  useLogoutConfirmStore.getState().open(null);
  expect(useLogoutConfirmStore.getState().isOpen).toBe(true);

  useAuthStore.setState({ user: signedInUser(11), status: AUTH_STATUS.AUTHENTICATED });
  expect(useLogoutConfirmStore.getState().isOpen).toBe(false);

  useLogoutConfirmStore.getState().open(null);
  useAuthStore.setState({ user: null, status: AUTH_STATUS.GUEST });
  expect(useLogoutConfirmStore.getState().isOpen).toBe(false);
});

test('should keep confirmation dialog open with error message when signOut fails', async () => {
  const originalSignOut = useAuthStore.getState().signOut;
  const logoutError = 'Сервер временно недоступен';
  const statusInternalServerError = 500;

  useAuthStore.setState({
    signOut: async () => {
      throw new ApiError(statusInternalServerError, logoutError);
    },
  });

  try {
    useLogoutConfirmStore.getState().open(null);
    await useLogoutConfirmStore.getState().confirm();

    expect(useAuthStore.getState().status).toBe(AUTH_STATUS.AUTHENTICATED);
    expect(useLogoutConfirmStore.getState().isOpen).toBe(true);
    expect(useLogoutConfirmStore.getState().isPending).toBe(false);
    expect(useLogoutConfirmStore.getState().error).toBe(logoutError);
  } finally {
    useAuthStore.setState({ signOut: originalSignOut });
  }
});
