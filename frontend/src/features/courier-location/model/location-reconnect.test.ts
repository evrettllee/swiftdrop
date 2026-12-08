import { expect, test } from '@playwright/test';
import { GEO_PROBLEM } from '../config/geolocation';
import { POINT_A, POINT_B, setupLocationHarness } from './location-harness';

test('should keep shift state and avoid burst sends across temporary socket disconnect and reconnect', async () => {
  const h = setupLocationHarness();
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });

  h.controller.onWatchPosition({ point: POINT_A, capturedAt: 1_000_000 });
  expect(h.sent).toEqual([POINT_A]);

  h.controller.sync({ isAvailable: true, isConnected: false, ownerId: 1 });
  expect(h.snapshot().point).toEqual(POINT_A);

  h.controller.onWatchPosition({ point: POINT_B, capturedAt: 1_002_000 });
  await h.controller.onTick();
  expect(h.sent).toEqual([POINT_A]);

  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  expect(h.sent).toEqual([POINT_A]);

  await h.controller.onTick();
  expect(h.sent).toEqual([POINT_A, POINT_B]);
});

test('should block delayed watch and stale ticks after shift expires', async () => {
  const h = setupLocationHarness();
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  h.controller.onWatchPosition({ point: POINT_A, capturedAt: 1_000_000 });

  h.advanceNow(200_000);
  await h.controller.onTick();
  expect(h.snapshot().problem).toBe(GEO_PROBLEM.FAILED);

  h.controller.sync({ isAvailable: false, isConnected: true, ownerId: 1 });
  h.controller.onWatchPosition({ point: POINT_B, capturedAt: 1_201_000 });
  await h.controller.onTick();

  expect(h.snapshot().point).toBeNull();
  expect(h.snapshot().problem).toBeNull();
  expect(h.sent).toEqual([POINT_A]);
});

test('should stop sending cached positions once geolocation permission is denied', async () => {
  const h = setupLocationHarness();
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  h.controller.onWatchPosition({ point: POINT_A, capturedAt: 1_000_000 });
  expect(h.sent).toEqual([POINT_A]);

  h.controller.onDenied();
  h.advanceNow(10_000);
  await h.controller.onTick();

  expect(h.snapshot().problem).toBe(GEO_PROBLEM.DENIED);
  expect(h.sent).toEqual([POINT_A]);
});
