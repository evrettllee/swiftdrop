import { expect, test } from '@playwright/test';
import type { Map as LeafletMap } from 'leaflet';
import { isMapAttached, settleMapAnimations } from './map-lifecycle';

function fakeMap(options: { hasPane: boolean; isConnected: boolean; hasProxy?: boolean }): {
  map: LeafletMap;
  getStopped: () => number;
  getDispatched: () => string[];
} {
  let stopped = 0;
  const dispatched: string[] = [];
  const proxy = options.hasProxy
    ? {
        dispatchEvent: (event: Event) =>
          dispatched.push(`${event.type}:${(event as TransitionEvent).propertyName ?? ''}`),
      }
    : null;
  const mapPane = options.hasPane ? { querySelector: () => proxy } : undefined;
  const map = {
    getPane: (name: string) => (name === 'mapPane' ? mapPane : undefined),
    getContainer: () => ({ isConnected: options.isConnected }),
    stop: () => {
      stopped += 1;
    },
  } as unknown as LeafletMap;

  return {
    map,
    getStopped: () => stopped,
    getDispatched: () => dispatched,
  };
}

test('should treat null, detached container, and removed mapPane as not attached', () => {
  expect(isMapAttached(null)).toBe(false);
  expect(isMapAttached(fakeMap({ hasPane: false, isConnected: true }).map)).toBe(false);
  expect(isMapAttached(fakeMap({ hasPane: true, isConnected: false }).map)).toBe(false);
  expect(isMapAttached(fakeMap({ hasPane: true, isConnected: true }).map)).toBe(true);
});

test('should stop map animations and dispatch transform transitionend when attached', () => {
  const attached = fakeMap({ hasPane: true, isConnected: true, hasProxy: true });
  settleMapAnimations(attached.map);
  expect(attached.getStopped()).toBe(1);
  expect(attached.getDispatched()).toEqual(['transitionend:transform']);

  const withoutProxy = fakeMap({ hasPane: true, isConnected: true, hasProxy: false });
  settleMapAnimations(withoutProxy.map);
  expect(withoutProxy.getStopped()).toBe(1);

  const detached = fakeMap({ hasPane: false, isConnected: true, hasProxy: false });
  settleMapAnimations(detached.map);
  expect(detached.getStopped()).toBe(0);
});
