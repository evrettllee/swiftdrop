import { expect, test } from '@playwright/test';
import {
  AUTH_SYNC_EVENT,
  isLogoutEventObsolete,
  publishAuthSyncEvent,
  resetAuthSyncForTests,
  subscribeAuthSync,
} from './auth-sync';
import {
  AUTH_SYNC_EVENT_STORAGE_KEY,
  AUTH_SYNC_STATE_STORAGE_KEY,
  parseAuthSyncEvent,
} from './auth-sync-protocol';

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

test('should reject malformed events and extra sensitive fields', () => {
  expect(parseAuthSyncEvent(null)).toBeNull();
  expect(parseAuthSyncEvent({ type: 'unknown', senderId: 'a', seq: 1, at: 1 })).toBeNull();
  expect(
    parseAuthSyncEvent({
      type: AUTH_SYNC_EVENT.LOGIN,
      senderId: 'other-tab',
      seq: 1,
      at: 100,
      email: 'leak@example.com',
    }),
  ).toBeNull();
  expect(
    parseAuthSyncEvent({
      type: AUTH_SYNC_EVENT.LOGOUT,
      senderId: 'other-tab',
      seq: 1,
      at: 100,
      token: 'secret',
    }),
  ).toBeNull();
  expect(
    parseAuthSyncEvent({
      type: AUTH_SYNC_EVENT.LOGOUT,
      senderId: 'other-tab',
      seq: 1,
      at: 100,
    }),
  ).toEqual({
    type: AUTH_SYNC_EVENT.LOGOUT,
    senderId: 'other-tab',
    seq: 1,
    at: 100,
  });
});

test('should fall back to storage event and deduplicate incoming events', () => {
  const previousBroadcastChannel = globalThis.BroadcastChannel;
  const previousWindow = globalThis.window;
  const listeners = new Map<string, Set<(event: StorageEvent) => void>>();
  const storage = createMemoryStorage();

  Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: undefined });
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: storage,
      addEventListener: (name: string, fn: (event: StorageEvent) => void) => {
        const set = listeners.get(name) ?? new Set();
        set.add(fn);
        listeners.set(name, set);
      },
      removeEventListener: (name: string, fn: (event: StorageEvent) => void) => {
        listeners.get(name)?.delete(fn);
      },
    },
  });

  resetAuthSyncForTests();
  const received: string[] = [];
  const stop = subscribeAuthSync((event) => received.push(`${event.senderId}:${event.seq}`));

  try {
    const emitStorage = (payload: unknown) => {
      const storageEvent = {
        key: AUTH_SYNC_EVENT_STORAGE_KEY,
        newValue: JSON.stringify(payload),
      } as StorageEvent;
      listeners.get('storage')?.forEach((fn) => fn(storageEvent));
    };

    const selfEvent = publishAuthSyncEvent(AUTH_SYNC_EVENT.LOGOUT);
    emitStorage(selfEvent);
    emitStorage({ type: AUTH_SYNC_EVENT.LOGOUT, senderId: 'tab-b', seq: 2, at: 10 });
    emitStorage({ type: AUTH_SYNC_EVENT.LOGOUT, senderId: 'tab-b', seq: 2, at: 10 });
    emitStorage({ type: AUTH_SYNC_EVENT.LOGOUT, senderId: 'tab-b', seq: 1, at: 9 });
    emitStorage({ type: AUTH_SYNC_EVENT.LOGIN, senderId: 'tab-b', seq: 3, at: 11 });

    expect(received).toEqual(['tab-b:2', 'tab-b:3']);

    storage.setItem(AUTH_SYNC_STATE_STORAGE_KEY, JSON.stringify({ state: 'auth', seq: 5, at: 20 }));
    expect(isLogoutEventObsolete(4)).toBe(true);
    expect(isLogoutEventObsolete(5)).toBe(false);
  } finally {
    stop();
    expect(listeners.get('storage')?.size ?? 0).toBe(0);
    Object.defineProperty(globalThis, 'BroadcastChannel', {
      configurable: true,
      value: previousBroadcastChannel,
    });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow });
    resetAuthSyncForTests();
  }
});

test('should ignore storage errors when browser storage is restricted', () => {
  const previousWindow = globalThis.window;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      get localStorage() {
        throw new Error('blocked');
      },
      get sessionStorage() {
        throw new Error('blocked');
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
  });

  try {
    expect(() => publishAuthSyncEvent(AUTH_SYNC_EVENT.LOGOUT)).not.toThrow();
    expect(isLogoutEventObsolete(1)).toBe(false);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: previousWindow });
    resetAuthSyncForTests();
  }
});
