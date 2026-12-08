import type { Page } from '@playwright/test';
import { SOCKET_EVENTS } from '../../../src/shared/realtime/socket-events';
import type { AppSocketStub } from '../app-socket';
import { fromFixedNow } from '../clock';
import { stubMapbox } from '../mapbox';
import { COURIER_SEGMENT, PARCEL_SEGMENT } from '../routing';
import { openAsManager } from './manager';
import {
  filterAndCountCouriers,
  makeCourierFixture,
  mapCouriers,
  OFFER_ORDER_ID,
  type RawMapCourier,
  sortCourierFixtures,
} from './manager-map-fixtures';
import { assignedOrder, minutesAhead, type RawManagerOrder } from './manager-order-fixtures';

const MAP_URL = /\/api\/manager\/couriers\/map(\?.*)?$/;
const LIST_URL = /\/api\/manager\/couriers(\?.*)?$/;
const ORDER_URL = /\/api\/manager\/orders\/(\d+)$/;
const ROUTE_URL = /\/api\/manager\/orders\/\d+\/route$/;

export const MAP_PATH = '/manager/map';
export { makeCourierFixture, mapCouriers, OFFER_ORDER_ID, type RawMapCourier };

export type CouriersMapStub = {
  items: RawMapCourier[];
  status: number;
  listStatus: number | null;
  requests: URL[];
  listRequests: URL[];
  order: RawManagerOrder;
  orderRequests: number[];
  routeRequests: number;
  socket: AppSocketStub;
};

export async function stubCouriersMap(page: Page): Promise<CouriersMapStub> {
  const { socket } = await openAsManager(page);
  await stubMapbox(page);
  const stub: CouriersMapStub = {
    items: mapCouriers(),
    status: 200,
    listStatus: null,
    requests: [],
    listRequests: [],
    order: { ...assignedOrder(), status: 'in_transit', estimatedDeliveryAt: minutesAhead(12) },
    orderRequests: [],
    routeRequests: 0,
    socket,
  };

  await page.route(MAP_URL, (route) => {
    const url = new URL(route.request().url());
    stub.requests.push(url);
    const { counts, filtered } = filterAndCountCouriers(stub.items, url);
    return stub.status === 200
      ? route.fulfill({ json: { items: filtered, counts } })
      : route.fulfill({ status: stub.status, json: { message: 'error' } });
  });
  await page.route(LIST_URL, (route) => {
    const url = new URL(route.request().url());
    stub.listRequests.push(url);
    const effectiveStatus = stub.listStatus ?? stub.status;
    if (effectiveStatus !== 200) {
      return route.fulfill({ status: effectiveStatus, json: { message: 'error' } });
    }
    const { filtered } = filterAndCountCouriers(stub.items, url);
    const sorted = sortCourierFixtures(filtered, url.searchParams.get('sort'));
    const limit = Number(url.searchParams.get('limit') ?? 20);
    const reqPage = Number(url.searchParams.get('page') ?? 1);
    const start = (reqPage - 1) * limit;
    const until = Number(url.searchParams.get('until') ?? filtered.at(-1)?.courierId ?? 1);
    return route.fulfill({
      json: { items: sorted.slice(start, start + limit), total: sorted.length, page: reqPage, limit, until },
    });
  });
  await page.route(ORDER_URL, (route) => {
    stub.orderRequests.push(Number(ORDER_URL.exec(route.request().url())?.[1]));
    return route.fulfill({ json: stub.order });
  });
  await page.route(ROUTE_URL, (route) => {
    stub.routeRequests += 1;
    return route.fulfill({
      json: { segments: [COURIER_SEGMENT, PARCEL_SEGMENT], courierPosition: null, pickupEtaAt: null },
    });
  });
  return stub;
}

export function lastMapRequest(stub: CouriersMapStub): URLSearchParams {
  return stub.requests.at(-1)?.searchParams ?? new URLSearchParams();
}

export function lastListRequest(stub: CouriersMapStub): URLSearchParams {
  return stub.listRequests.at(-1)?.searchParams ?? new URLSearchParams();
}

export function pushLocation(stub: CouriersMapStub, courierId: number, lat: number, lng: number) {
  stub.socket.push(SOCKET_EVENTS.STAFF_COURIER_LOCATION, {
    courierId,
    lat,
    lng,
    at: fromFixedNow(0).toISOString(),
  });
}

export function pushCourierOnline(stub: CouriersMapStub, courierId: number) {
  stub.socket.push(SOCKET_EVENTS.STAFF_COURIER, { courierId, kind: 'online' });
}
