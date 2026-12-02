import { expect, test } from '@playwright/test';
import { GEO_PROBLEM } from '../config/geolocation';
import { POINT_A, POINT_B, POINT_C, setupLocationHarness } from './location-harness';

test('should ignore delayed recheck result after newer watch coordinate arrives', async () => {
  const h = setupLocationHarness();
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });

  const recheckPromise = h.controller.recheck();
  expect(h.snapshot().isChecking).toBe(true);

  h.controller.onWatchPosition({ point: POINT_B, capturedAt: 1_000_050 });
  expect(h.snapshot().point).toEqual(POINT_B);

  h.reads[0].resolve({ point: POINT_A, capturedAt: 1_000_100 });
  await recheckPromise;

  expect(h.snapshot().isChecking).toBe(false);
  expect(h.snapshot().point).toEqual(POINT_B);
  expect(h.sent).toEqual([POINT_B]);
});

test('should keep latest state when concurrent rechecks resolve out of order', async () => {
  const h = setupLocationHarness();
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });

  const first = h.controller.recheck();
  const second = h.controller.recheck();
  expect(h.snapshot().isChecking).toBe(true);

  h.reads[1].resolve({ point: POINT_C, capturedAt: 1_000_020 });
  await second;
  expect(h.snapshot().isChecking).toBe(false);
  expect(h.snapshot().point).toEqual(POINT_C);

  h.reads[0].resolve(GEO_PROBLEM.DENIED);
  await first;
  expect(h.snapshot().problem).toBeNull();
  expect(h.snapshot().point).toEqual(POINT_C);
  expect(h.sent).toEqual([POINT_C]);
});

test('should ignore pending recheck after reset or dispose without mutating state or sending', async () => {
  const h1 = setupLocationHarness();
  h1.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  const pendingReset = h1.controller.recheck();
  h1.controller.reset();
  h1.reads[0].resolve({ point: POINT_A, capturedAt: 1_000_000 });
  await pendingReset;

  expect(h1.snapshot().point).toBeNull();
  expect(h1.snapshot().isChecking).toBe(false);
  expect(h1.sent).toEqual([]);
  expect(h1.storeUpdates.at(-1)).toBeNull();

  const h2 = setupLocationHarness();
  h2.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  const pendingDispose = h2.controller.recheck();
  h2.controller.dispose();
  h2.reads[0].resolve({ point: POINT_A, capturedAt: 1_000_000 });
  await pendingDispose;

  expect(h2.sent).toEqual([]);
  expect(h2.snapshot().point).toBeNull();
});

test('should clear coordinates on external off-shift transition and avoid stale carryover on new shift', async () => {
  const h = setupLocationHarness();
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  h.controller.onWatchPosition({ point: POINT_A, capturedAt: 1_000_000 });
  expect(h.snapshot().point).toEqual(POINT_A);

  const pending = h.controller.recheck();
  h.controller.sync({ isAvailable: false, isConnected: true, ownerId: 1 });

  expect(h.snapshot().point).toBeNull();
  expect(h.snapshot().isChecking).toBe(false);
  expect(h.storeUpdates.at(-1)).toBeNull();

  h.reads[0].resolve({ point: POINT_B, capturedAt: 1_000_010 });
  await pending;
  expect(h.snapshot().point).toBeNull();
  expect(h.sent).toEqual([POINT_A]);

  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  expect(h.snapshot().point).toBeNull();
});

test('should isolate location state and cancel pending callbacks on session-owner change', async () => {
  const h = setupLocationHarness();
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 10 });
  h.controller.onWatchPosition({ point: POINT_A, capturedAt: 1_000_000 });
  const pending = h.controller.recheck();

  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 20 });
  expect(h.snapshot().point).toBeNull();
  expect(h.storeUpdates.at(-1)).toBeNull();

  h.reads[0].resolve({ point: POINT_B, capturedAt: 1_000_010 });
  await pending;
  expect(h.snapshot().point).toBeNull();
  expect(h.sent).toEqual([POINT_A]);
});
