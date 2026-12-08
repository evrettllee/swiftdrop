import { expect, test } from '@playwright/test';
import { runServerDisconnect } from './server-disconnect';
import {
  clearSessionRotationGrace,
  invalidateSessionRotation,
  runWithSessionRotation,
} from './session-rotation';

test('should reconnect directly with fresh cookies when server disconnect races with rotation', async () => {
  invalidateSessionRotation();
  let finish: (() => void) | undefined;
  let connected = 0;
  let refreshed = 0;
  let cleared = 0;

  const rotation = runWithSessionRotation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );

  const disconnect = runServerDisconnect({
    connect: () => {
      connected += 1;
    },
    reconnectWithFreshSession: async () => {
      refreshed += 1;
    },
    isStillActive: () => true,
    setReconnecting: () => undefined,
    clearRefreshed: () => {
      cleared += 1;
    },
  });

  finish?.();
  await rotation;
  await disconnect;

  expect(connected).toBe(1);
  expect(cleared).toBe(1);
  expect(refreshed).toBe(0);
});

test('should fall back to session refresh when rotation fails or after connect clears grace', async () => {
  invalidateSessionRotation();
  let fail: ((error: Error) => void) | undefined;
  let connected = 0;
  let refreshed = 0;

  const rotation = runWithSessionRotation(
    () =>
      new Promise<void>((_resolve, reject) => {
        fail = reject;
      }),
  );

  const disconnect = runServerDisconnect({
    connect: () => {
      connected += 1;
    },
    reconnectWithFreshSession: async () => {
      refreshed += 1;
    },
    isStillActive: () => true,
    setReconnecting: () => undefined,
    clearRefreshed: () => undefined,
  });

  fail?.(new Error('rejected'));
  await expect(rotation).rejects.toThrow('rejected');
  await disconnect;
  expect(connected).toBe(0);
  expect(refreshed).toBe(1);

  await runWithSessionRotation(async () => 'ok');
  clearSessionRotationGrace();
  await runServerDisconnect({
    connect: () => {
      connected += 1;
    },
    reconnectWithFreshSession: async () => {
      refreshed += 1;
    },
    isStillActive: () => true,
    setReconnecting: () => undefined,
    clearRefreshed: () => undefined,
  });
  expect(connected).toBe(0);
  expect(refreshed).toBe(2);
});

test('should never reconnect obsolete socket when session ends during in-flight rotation', async () => {
  invalidateSessionRotation();
  let finish: (() => void) | undefined;
  let active = true;
  let connected = 0;
  let refreshed = 0;

  const rotation = runWithSessionRotation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );

  const disconnect = runServerDisconnect({
    connect: () => {
      connected += 1;
    },
    reconnectWithFreshSession: async () => {
      refreshed += 1;
    },
    isStillActive: () => active,
    setReconnecting: () => undefined,
    clearRefreshed: () => undefined,
  });

  active = false;
  invalidateSessionRotation();
  finish?.();
  await rotation;
  await disconnect;

  expect(connected).toBe(0);
  expect(refreshed).toBe(0);
});
