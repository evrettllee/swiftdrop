import type { Page } from '@playwright/test';
import type { CouriersMapStub } from './manager-map';
import { type RawZone, rawZones, type ZonesStub } from './manager-zones';

export type MapZonesStub = Pick<ZonesStub, 'zones' | 'listRequests' | 'zoneRequests' | 'socket'> & {
  listStatus: number;
  failingZoneIds: Set<number>;
};

export function boxesOverlap(
  a: { x: number; y: number; width: number; height: number } | null,
  b: { x: number; y: number; width: number; height: number } | null,
): boolean {
  if (a === null || b === null) {
    return true;
  }

  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export async function attachMapZoneRoutes(
  page: Page,
  mapStub: CouriersMapStub,
): Promise<MapZonesStub> {
  const stub: MapZonesStub = {
    zones: rawZones(),
    listRequests: 0,
    zoneRequests: [],
    socket: mapStub.socket,
    listStatus: 200,
    failingZoneIds: new Set<number>(),
  };

  await page.route(/\/api\/manager\/zones$/, (route) => {
    stub.listRequests += 1;

    return stub.listStatus !== 200
      ? route.fulfill({ status: stub.listStatus, json: { message: 'zones error' } })
      : route.fulfill({
          json: stub.zones.map(({ ring: _ring, ...item }: RawZone) => item),
        });
  });

  await page.route(/\/api\/manager\/zones\/(\d+)$/, (route) => {
    const zoneId = Number(/\/api\/manager\/zones\/(\d+)$/.exec(route.request().url())?.[1]);
    stub.zoneRequests.push(zoneId);

    if (stub.failingZoneIds.has(zoneId)) {
      return route.fulfill({ status: 503, json: { message: 'zone error' } });
    }

    const found = stub.zones.find((item) => item.id === zoneId);

    return found === undefined
      ? route.fulfill({ status: 404, json: { message: 'Зона не найдена' } })
      : route.fulfill({ json: { ...found, polygon: [[...found.ring, found.ring[0]]] } });
  });

  return stub;
}
