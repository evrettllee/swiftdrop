import { expect, test } from '@playwright/test';
import type { CourierMapItem } from '@/shared/staff-api';
import { MAP_FILTER } from '../config/map';
import {
  compareCouriers,
  countForFilter,
  filterChips,
  isInFilter,
  liveCounts,
  liveState,
  nextRadioIndex,
  statesOf,
} from './courier-state';
import { toLiveCouriers } from './live-couriers';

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

test('should ask for the free couriers and those with an offer under one chip', () => {
  expect(statesOf(null)).toBeNull();
  expect(statesOf(MAP_FILTER.FREE)).toEqual(['free', 'offer']);
  expect(statesOf(MAP_FILTER.ON_ORDER)).toEqual(['on_order']);
  expect(statesOf(MAP_FILTER.NO_SIGNAL)).toEqual(['no_signal']);
  expect(isInFilter('offer', MAP_FILTER.FREE)).toBe(true);
  expect(isInFilter('offer', MAP_FILTER.ON_ORDER)).toBe(false);
});

test('should sum the four states of the API into the chips of the design', () => {
  const counts = { free: 5, offer: 2, on_order: 4, no_signal: 1 };
  const chips = filterChips(counts);

  expect(countForFilter(counts, null)).toBe(12);
  expect(countForFilter(counts, MAP_FILTER.FREE)).toBe(7);
  expect(countForFilter(counts, MAP_FILTER.ON_ORDER)).toBe(4);
  expect(countForFilter(counts, MAP_FILTER.NO_SIGNAL)).toBe(1);
  expect(chips).toEqual([
    { filter: null, count: 12 },
    { filter: MAP_FILTER.FREE, count: 7 },
    { filter: MAP_FILTER.ON_ORDER, count: 4 },
    { filter: MAP_FILTER.NO_SIGNAL, count: 1 },
  ]);
});

test('should move across the state radio group with arrows, home and end keys', () => {
  expect(nextRadioIndex('ArrowRight', 0, 4)).toBe(1);
  expect(nextRadioIndex('ArrowDown', 3, 4)).toBe(0);
  expect(nextRadioIndex('ArrowLeft', 0, 4)).toBe(3);
  expect(nextRadioIndex('ArrowUp', 2, 4)).toBe(1);
  expect(nextRadioIndex('Home', 2, 4)).toBe(0);
  expect(nextRadioIndex('End', 1, 4)).toBe(3);
  expect(nextRadioIndex('Enter', 1, 4)).toBeNull();
  expect(nextRadioIndex('ArrowRight', 0, 0)).toBeNull();
});

test('should take the state from the order, the offer and the age of the position', () => {
  const fresh = NOW - 60_000;

  expect(liveState({ seenAt: fresh, activeOrder: null, openOfferOrderId: null }, NOW)).toBe('free');
  expect(liveState({ seenAt: fresh, activeOrder: null, openOfferOrderId: 7 }, NOW)).toBe('offer');
  expect(
    liveState(
      { seenAt: fresh, activeOrder: { orderId: 7, status: 'in_transit' }, openOfferOrderId: 7 },
      NOW,
    ),
  ).toBe('on_order');
  expect(liveState({ seenAt: fresh - 1, activeOrder: null, openOfferOrderId: null }, NOW)).toBe(
    'no_signal',
  );
  expect(liveState({ seenAt: null, activeOrder: null, openOfferOrderId: null }, NOW)).toBe(
    'no_signal',
  );
});

test('should move the counts of the loaded couriers to their state on the page', () => {
  const items = [
    item(1, { positionAgeSec: 50 }),
    item(2, { state: 'on_order', activeOrder: { orderId: 3, status: 'in_transit' } }),
  ];
  const live = toLiveCouriers(items, NOW, new Map(), NOW + 20_000);

  expect(liveCounts({ free: 3, offer: 1, on_order: 2, no_signal: 0 }, items, live)).toEqual({
    free: 2,
    offer: 1,
    on_order: 2,
    no_signal: 1,
  });
});

test('should group the list by the state and sort the group by the name, then by the id', () => {
  const items = [
    item(1, { name: 'Яна Белая' }),
    item(2, { name: 'Борис Зуев', positionAgeSec: 120 }),
    item(3, { name: 'Олег Ким', activeOrder: { orderId: 5, status: 'in_transit' } }),
    item(4, { name: 'Анна Ли', openOfferOrderId: 6 }),
    item(5, { name: 'Анна Ли' }),
    item(6, { name: 'Анна Ли' }),
    item(7, { name: 'Вера Ан', activeOrder: { orderId: 8, status: 'picked_up' } }),
  ];
  const sorted = toLiveCouriers(items, NOW, new Map(), NOW).sort(compareCouriers);

  expect(sorted.map(({ courierId }) => courierId)).toEqual([7, 3, 4, 2, 5, 6, 1]);
});
