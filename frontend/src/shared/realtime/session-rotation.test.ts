import { expect, test } from '@playwright/test';
import {
  awaitSessionRotation,
  clearSessionRotationGrace,
  invalidateSessionRotation,
  runWithSessionRotation,
} from './session-rotation';

test('should resolve in-flight session rotation as true when work succeeds', async () => {
  invalidateSessionRotation();
  let release: (() => void) | undefined;

  const task = runWithSessionRotation(
    () =>
      new Promise<string>((resolve) => {
        release = () => resolve('ok');
      }),
  );

  const pending = awaitSessionRotation();
  expect(pending).not.toBeNull();
  release?.();

  await expect(task).resolves.toBe('ok');
  await expect(pending).resolves.toBe(true);
});

test('should resolve in-flight session rotation as false when work rejects', async () => {
  invalidateSessionRotation();
  let fail: ((error: Error) => void) | undefined;

  const task = runWithSessionRotation(
    () =>
      new Promise<void>((_resolve, reject) => {
        fail = reject;
      }),
  );

  const pending = awaitSessionRotation();
  expect(pending).not.toBeNull();
  fail?.(new Error('invalid password'));

  await expect(task).rejects.toThrow('invalid password');
  await expect(pending).resolves.toBe(false);
  expect(awaitSessionRotation()).toBeNull();
});

test('should consume recent session rotation grace once and clear on connect or invalidation', async () => {
  invalidateSessionRotation();

  await expect(runWithSessionRotation(async () => 'done')).resolves.toBe('done');
  await expect(awaitSessionRotation()).resolves.toBe(true);
  expect(awaitSessionRotation()).toBeNull();

  await expect(runWithSessionRotation(async () => 'done')).resolves.toBe('done');
  clearSessionRotationGrace();
  expect(awaitSessionRotation()).toBeNull();
});

test('should handle concurrent rotations and reject stale completion after invalidation', async () => {
  invalidateSessionRotation();
  let finishFirst: (() => void) | undefined;
  let failSecond: ((error: Error) => void) | undefined;

  const first = runWithSessionRotation(
    () =>
      new Promise<void>((resolve) => {
        finishFirst = resolve;
      }),
  );
  const second = runWithSessionRotation(
    () =>
      new Promise<void>((_resolve, reject) => {
        failSecond = reject;
      }),
  );

  const pending = awaitSessionRotation();
  finishFirst?.();
  await first;
  failSecond?.(new Error('second failed'));
  await expect(second).rejects.toThrow('second failed');
  await expect(pending).resolves.toBe(true);
  clearSessionRotationGrace();

  let finishThird: (() => void) | undefined;
  const third = runWithSessionRotation(
    () =>
      new Promise<void>((resolve) => {
        finishThird = resolve;
      }),
  );
  const invalidatedPending = awaitSessionRotation();
  invalidateSessionRotation();
  finishThird?.();
  await third;

  await expect(invalidatedPending).resolves.toBe(false);
  expect(awaitSessionRotation()).toBeNull();
});
