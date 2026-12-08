import { expect, test } from '@playwright/test';
import { GEO_PROBLEM } from '../config/geolocation';
import { POINT_A, POINT_B, setupLocationHarness } from './location-harness';

test('should display cached coordinate locally but refuse sending it once capture age exceeds freshness', async () => {
  const h = setupLocationHarness(1_000_000);
  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });

  h.controller.onWatchPosition({ point: POINT_A, capturedAt: 1_000_000 - 180_000 });
  await Promise.resolve();

  expect(h.snapshot().point).toEqual(POINT_A);
  expect(h.sent).toEqual([]);
  expect(h.snapshot().problem).toBe(GEO_PROBLEM.FAILED);

  h.controller.onWatchPosition({ point: POINT_B, capturedAt: 1_000_000 - 30_000 });
  await Promise.resolve();
  expect(h.sent).toEqual([POINT_B]);
  expect(h.snapshot().problem).toBeNull();

  h.advanceNow(95_000);
  await h.controller.onTick();
  expect(h.sent).toEqual([POINT_B]);
  expect(h.snapshot().problem).toBe(GEO_PROBLEM.FAILED);
});

test('should render marker immediately without socket ack and resume throttled sending on reconnect', async () => {
  const h = setupLocationHarness(1_000_000);
  const deferredSend = h.blockSend();
  h.controller.sync({ isAvailable: true, isConnected: false, ownerId: 1 });
  h.controller.onWatchPosition({ point: POINT_A, capturedAt: 1_000_000 });

  expect(h.snapshot().point).toEqual(POINT_A);
  expect(h.sent).toEqual([]);

  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  await Promise.resolve();
  expect(h.snapshot().point).toEqual(POINT_A);
  expect(h.sent).toEqual([POINT_A]);
  deferredSend.resolve(undefined);
  await Promise.resolve();

  h.controller.sync({ isAvailable: true, isConnected: false, ownerId: 1 });
  h.advanceNow(4_000);
  h.controller.onWatchPosition({ point: POINT_B, capturedAt: 1_004_000 });
  await h.controller.onTick();
  expect(h.sent).toEqual([POINT_A]);

  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  expect(h.sent).toEqual([POINT_A]);

  h.advanceNow(2_000);
  await h.controller.onTick();
  expect(h.sent).toEqual([POINT_A, POINT_B]);
});

test('should enforce original capture timestamp in sendNow and refuse sending stale goOnline fix', async () => {
  const h = setupLocationHarness(1_000_000);
  h.controller.sync({ isAvailable: false, isConnected: true, ownerId: 1 });

  await h.controller.sendNow({ point: POINT_A, capturedAt: 1_000_000 - 180_000 });
  expect(h.snapshot().point).toEqual(POINT_A);
  expect(h.sent).toEqual([]);
  expect(h.snapshot().problem).toBe(GEO_PROBLEM.FAILED);

  await h.controller.sendNow({ point: POINT_B, capturedAt: 1_000_000 - 30_000 });
  expect(h.sent).toEqual([POINT_B]);
  expect(h.snapshot().problem).toBeNull();

  h.controller.sync({ isAvailable: true, isConnected: true, ownerId: 1 });
  h.advanceNow(95_000);
  await h.controller.onTick();
  expect(h.sent).toEqual([POINT_B]);
  expect(h.snapshot().problem).toBe(GEO_PROBLEM.FAILED);
});
