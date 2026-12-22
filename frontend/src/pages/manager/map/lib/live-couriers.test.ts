import { expect, test } from '@playwright/test';
import { type CourierMapItem, MANAGER_COURIER_SORT_VALUES } from '@/shared/staff-api';
import { pointOf } from './courier-state';
import { toLiveCouriers } from './live-couriers';
import { COURIER_SORT_OPTIONS } from './sort-options';

const NOW = 1_000_000_000;

function item(courierId: number, patch: Partial<CourierMapItem> = {}): CourierMapItem {
  return {
    courierId,
    name: `Курьер ${courierId}`,
    avatarUrl: null,
    phone: null,
    vehicleType: 'car',
    lat: 53.9,
    lng: 27.56,
    positionAt: new Date(NOW - 5000),
    positionAgeSec: 5,
    state: 'free',
    activeOrder: null,
    openOfferOrderId: null,
    ratingAverage: null,
    ratingCount: 0,
    ...patch,
  };
}

test('should lose the signal of a courier once the position is older than a minute', () => {
  const items = [
    item(1, { positionAgeSec: 50 }),
    item(2, { positionAgeSec: 5, state: 'offer', openOfferOrderId: 9 }),
  ];

  expect(toLiveCouriers(items, NOW, new Map(), NOW).map(({ state }) => state)).toEqual([
    'free',
    'offer',
  ]);
  expect(toLiveCouriers(items, NOW, new Map(), NOW + 20_000).map(({ state }) => state)).toEqual([
    'no_signal',
    'offer',
  ]);
});

test('should bring the signal back with a newer position and move the courier', () => {
  const items = [
    item(1, {
      state: 'no_signal',
      positionAgeSec: 300,
      activeOrder: { orderId: 4, status: 'picked_up' },
    }),
  ];
  const updates = new Map([
    [1, { lat: 53.91, lng: 27.57, serverAtMs: NOW + 1000, seenAt: NOW + 1000 }],
  ]);
  const [courier] = toLiveCouriers(items, NOW, updates, NOW + 2000);

  expect(courier).toMatchObject({ lat: 53.91, lng: 27.57, state: 'on_order' });
});

test('should keep the loaded position when the update is older', () => {
  const items = [item(1, { positionAgeSec: 1, positionAt: new Date(NOW - 1000) })];
  const updates = new Map([[1, { lat: 1, lng: 2, serverAtMs: NOW - 30_000, seenAt: NOW }]]);
  const [courier] = toLiveCouriers(items, NOW, updates, NOW);

  expect(courier).toMatchObject({ lat: 53.9, lng: 27.56, seenAt: NOW - 1000 });
});

test('should compare server ordering independently from client clock skew ahead or behind', () => {
  const serverNow = NOW;
  const twoMinutesAhead = serverNow + 120_000;
  const twoMinutesBehind = serverNow - 120_000;
  const items = [item(1, { positionAt: new Date(serverNow - 5000), positionAgeSec: 5 })];

  const aheadUpdates = new Map([
    [1, { lat: 53.92, lng: 27.58, serverAtMs: serverNow - 1000, seenAt: twoMinutesAhead }],
  ]);
  const [aheadCourier] = toLiveCouriers(
    items,
    twoMinutesAhead,
    aheadUpdates,
    twoMinutesAhead + 1000,
  );
  expect(aheadCourier).toMatchObject({ lat: 53.92, lng: 27.58, state: 'free' });

  const behindUpdates = new Map([
    [1, { lat: 53.93, lng: 27.59, serverAtMs: serverNow - 1000, seenAt: twoMinutesBehind }],
  ]);
  const [behindCourier] = toLiveCouriers(
    items,
    twoMinutesBehind,
    behindUpdates,
    twoMinutesBehind + 61_000,
  );
  expect(behindCourier).toMatchObject({ lat: 53.93, lng: 27.59, state: 'no_signal' });
});

test('should return null point when courier coordinates are unavailable', () => {
  const [withoutCoords, withCoords] = toLiveCouriers(
    [item(1, { lat: null, lng: null, positionAt: null, positionAgeSec: null }), item(2)],
    NOW,
    new Map(),
    NOW,
  );

  expect(pointOf(withoutCoords)).toBeNull();
  expect(withoutCoords.state).toBe('no_signal');
  expect(pointOf(withCoords)).toEqual({ latitude: 53.9, longitude: 27.56 });
  expect(pointOf(null)).toBeNull();
});

test('should expose localized labels for every backend sort option', () => {
  expect(COURIER_SORT_OPTIONS.map(({ value }) => value)).toEqual([...MANAGER_COURIER_SORT_VALUES]);
  expect(COURIER_SORT_OPTIONS.every(({ label }) => label.trim().length > 0)).toBe(true);
});
