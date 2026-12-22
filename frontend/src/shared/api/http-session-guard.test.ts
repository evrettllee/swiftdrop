import { expect, test } from '@playwright/test';
import {
  ApiError,
  http,
  refreshSessionOrExpire,
  setHttpSessionGuard,
  setSessionExpiredHandler,
} from './http';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

test('should not replay a mutation after session epoch changes during refresh', async () => {
  const originalFetch = globalThis.fetch;
  let epoch = 1;
  let syncSeq = 1;
  let expiredCalls = 0;
  const calls: string[] = [];
  const refreshStarted = deferred<void>();
  const refreshGate = deferred<Response>();

  setHttpSessionGuard({
    getEpoch: () => epoch,
    getSyncSeq: () => syncSeq,
    isRefreshBlocked: () => false,
  });
  setSessionExpiredHandler(() => {
    expiredCalls += 1;
  });

  globalThis.fetch = async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    if (url.endsWith('/auth/refresh')) {
      refreshStarted.resolve();
      return refreshGate.promise;
    }
    return new Response(JSON.stringify({ message: 'unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const pending = http.post('/orders', { item: 'box' });
    await refreshStarted.promise;
    epoch = 2;
    syncSeq = 2;
    refreshGate.resolve(new Response(null, { status: 204 }));

    await expect(pending).rejects.toBeInstanceOf(ApiError);
    expect(calls).toEqual(['/api/orders', '/api/auth/refresh']);
    expect(expiredCalls).toBe(0);
  } finally {
    globalThis.fetch = originalFetch;
    setHttpSessionGuard(null);
    setSessionExpiredHandler(null);
  }
});

test('should skip refresh request when sync guard marks browser as logged out', async () => {
  const originalFetch = globalThis.fetch;
  let refreshCalls = 0;
  let expiredCalls = 0;

  setHttpSessionGuard({
    getEpoch: () => 1,
    getSyncSeq: () => 3,
    isRefreshBlocked: () => true,
  });
  setSessionExpiredHandler(() => {
    expiredCalls += 1;
  });

  globalThis.fetch = async () => {
    refreshCalls += 1;
    return new Response(null, { status: 401 });
  };

  try {
    await expect(refreshSessionOrExpire(1)).resolves.toBe(false);
    expect(refreshCalls).toBe(0);
    expect(expiredCalls).toBe(0);
  } finally {
    globalThis.fetch = originalFetch;
    setHttpSessionGuard(null);
    setSessionExpiredHandler(null);
  }
});

test('should not expire session when refresh fails with a transient network error', async () => {
  const originalFetch = globalThis.fetch;
  let expiredCalls = 0;

  setHttpSessionGuard({
    getEpoch: () => 5,
    getSyncSeq: () => 1,
    isRefreshBlocked: () => false,
  });
  setSessionExpiredHandler(() => {
    expiredCalls += 1;
  });

  globalThis.fetch = async () => {
    throw new Error('offline');
  };

  try {
    await expect(refreshSessionOrExpire(5)).resolves.toBe(false);
    expect(expiredCalls).toBe(0);
  } finally {
    globalThis.fetch = originalFetch;
    setHttpSessionGuard(null);
    setSessionExpiredHandler(null);
  }
});

test('should expire session when refresh returns 401 for the current epoch only', async () => {
  const originalFetch = globalThis.fetch;
  let epoch = 10;
  const expiredEpochs: Array<number | undefined> = [];

  setHttpSessionGuard({
    getEpoch: () => epoch,
    getSyncSeq: () => 1,
    isRefreshBlocked: () => false,
  });
  setSessionExpiredHandler((expectedEpoch) => {
    expiredEpochs.push(expectedEpoch);
  });

  globalThis.fetch = async () =>
    new Response(JSON.stringify({ message: 'expired' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });

  try {
    await expect(refreshSessionOrExpire(9)).resolves.toBe(false);
    expect(expiredEpochs).toEqual([]);

    await expect(refreshSessionOrExpire(10)).resolves.toBe(false);
    expect(expiredEpochs).toEqual([10]);
  } finally {
    globalThis.fetch = originalFetch;
    setHttpSessionGuard(null);
    setSessionExpiredHandler(null);
  }
});
