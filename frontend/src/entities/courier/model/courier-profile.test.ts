import { expect, test } from '@playwright/test';
import { AUTH_STATUS, ROLE, useAuthStore } from '@/shared/session';
import {
  getCourierProfile,
  refreshCourierProfile,
  resetCourierSessionState,
} from './courier-profile';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function profilePayload(isAvailable = true) {
  return {
    isAvailable,
    vehicle: { type: 'car', brand: null, model: null, licensePlate: null },
    activeOrderId: null,
    ratingAverage: null,
    ratingCount: 0,
    autoOfflineAt: null,
  };
}

test('should coalesce concurrent refreshCourierProfile calls within the same sessionEpoch', async () => {
  const originalFetch = globalThis.fetch;
  const gate = deferred<Response>();
  let calls = 0;

  resetCourierSessionState();
  useAuthStore.setState({
    user: {
      userId: 5,
      firstName: 'Иван',
      lastName: 'Курьер',
      email: 'c5@example.com',
      phone: null,
      role: ROLE.COURIER,
      emailVerified: true,
      avatarUrl: null,
    },
    status: AUTH_STATUS.AUTHENTICATED,
    sessionEpoch: 10,
  });

  globalThis.fetch = async () => {
    calls += 1;
    return gate.promise;
  };

  try {
    const first = refreshCourierProfile();
    const second = refreshCourierProfile();
    const third = refreshCourierProfile();

    gate.resolve(
      new Response(JSON.stringify(profilePayload(true)), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const results = await Promise.all([first, second, third]);
    expect(results).toEqual([true, true, true]);
    expect(calls).toBe(1);
    expect(getCourierProfile()?.isAvailable).toBe(true);
  } finally {
    globalThis.fetch = originalFetch;
    resetCourierSessionState();
  }
});

test('should discard stale refreshCourierProfile response after sessionEpoch changes', async () => {
  const originalFetch = globalThis.fetch;
  const firstGate = deferred<Response>();

  resetCourierSessionState();
  useAuthStore.setState({ status: AUTH_STATUS.AUTHENTICATED, sessionEpoch: 20 });

  let call = 0;
  globalThis.fetch = async () => {
    call += 1;
    return call === 1
      ? firstGate.promise
      : new Response(JSON.stringify(profilePayload(false)), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
  };

  try {
    const stale = refreshCourierProfile();
    resetCourierSessionState();
    useAuthStore.setState({ status: AUTH_STATUS.AUTHENTICATED, sessionEpoch: 21 });
    const fresh = refreshCourierProfile();

    expect(await fresh).toBe(true);
    expect(getCourierProfile()?.isAvailable).toBe(false);

    firstGate.resolve(
      new Response(JSON.stringify(profilePayload(true)), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await stale).toBe(false);
    expect(getCourierProfile()?.isAvailable).toBe(false);
  } finally {
    globalThis.fetch = originalFetch;
    resetCourierSessionState();
  }
});
