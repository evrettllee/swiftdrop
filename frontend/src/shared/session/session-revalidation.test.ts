import { expect, test } from '@playwright/test';
import { AUTH_STATUS } from './auth-status';
import { AUTH_SYNC_EVENT, publishAuthSyncEvent, resetAuthSyncForTests } from './auth-sync';
import { ROLE } from './auth-user';
import { resetAuthInitializationForTests, useAuthStore } from './session-store';

function makeUser(userId: number, firstName = 'Анна') {
  return {
    userId,
    firstName,
    lastName: 'Тестова',
    email: `user${userId}@example.com`,
    phone: '+375291234567',
    role: ROLE.CLIENT,
    emailVerified: true,
    avatarUrl: null,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

test('should discard stale initialize response after local login bumps sessionEpoch', async () => {
  const originalFetch = globalThis.fetch;
  const meGate = deferred<Response>();
  resetAuthInitializationForTests();
  useAuthStore.setState({ user: null, status: AUTH_STATUS.LOADING, sessionEpoch: 0 });

  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith('/auth/me')) return meGate.promise;
    return new Response(JSON.stringify({ user: makeUser(2, 'Борис') }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const init = useAuthStore.getState().initialize();
    await useAuthStore.getState().signIn({ email: 'b@example.com', password: 'password123' });
    meGate.resolve(
      new Response(JSON.stringify(makeUser(1, 'Старый')), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await init;

    expect(useAuthStore.getState().user?.userId).toBe(2);
    expect(useAuthStore.getState().status).toBe(AUTH_STATUS.AUTHENTICATED);
  } finally {
    globalThis.fetch = originalFetch;
    resetAuthInitializationForTests();
    resetAuthSyncForTests();
  }
});

test('should preserve sessionEpoch on same-user revalidation and bump on user change', async () => {
  const originalFetch = globalThis.fetch;
  let serverUser = makeUser(7, 'Анна');
  useAuthStore.setState({
    user: serverUser,
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 4,
  });

  globalThis.fetch = async () =>
    new Response(JSON.stringify(serverUser), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });

  try {
    serverUser = makeUser(7, 'Анна Обновлённая');
    await useAuthStore.getState().revalidateSession({ source: 'sync' });
    expect(useAuthStore.getState().user?.firstName).toBe('Анна Обновлённая');
    expect(useAuthStore.getState().sessionEpoch).toBe(4);

    serverUser = makeUser(8, 'Борис');
    await useAuthStore.getState().revalidateSession({ source: 'sync' });
    expect(useAuthStore.getState().user?.userId).toBe(8);
    expect(useAuthStore.getState().sessionEpoch).toBe(5);
  } finally {
    globalThis.fetch = originalFetch;
    resetAuthInitializationForTests();
  }
});

test('should preserve authenticated state on transient revalidation failure and clear on 401', async () => {
  const originalFetch = globalThis.fetch;
  let nextStatus = 0;
  useAuthStore.setState({
    user: makeUser(7),
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 2,
  });

  globalThis.fetch = async () => {
    if (nextStatus === 0) throw new Error('offline');
    return new Response(JSON.stringify({ message: 'unauthorized' }), {
      status: nextStatus,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    await useAuthStore.getState().revalidateSession({ source: 'resume' });
    expect(useAuthStore.getState().status).toBe(AUTH_STATUS.AUTHENTICATED);

    publishAuthSyncEvent(AUTH_SYNC_EVENT.LOGOUT);
    nextStatus = 401;
    await useAuthStore.getState().revalidateSession({ source: 'resume' });
    expect(useAuthStore.getState().status).toBe(AUTH_STATUS.GUEST);
    expect(useAuthStore.getState().user).toBeNull();
  } finally {
    globalThis.fetch = originalFetch;
    resetAuthInitializationForTests();
    resetAuthSyncForTests();
  }
});

test('should clear local state on remote logout without calling logout API', async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  useAuthStore.setState({
    user: makeUser(7),
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 1,
  });
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(null, { status: 204 });
  };

  try {
    useAuthStore.getState().applyRemoteLogout();
    expect(useAuthStore.getState().status).toBe(AUTH_STATUS.GUEST);
    expect(useAuthStore.getState().user).toBeNull();
    expect(fetchCalls).toBe(0);
  } finally {
    globalThis.fetch = originalFetch;
    resetAuthInitializationForTests();
  }
});
