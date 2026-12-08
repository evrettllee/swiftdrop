import { expect, type Page, test } from '@playwright/test';
import { VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { CITY_CENTER } from '../../src/shared/config/map';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { MAP_CLASS, MAP_TEXTS } from '../../src/shared/ui/route-map/map';
import { stubHistory } from '../support/courier/courier-history';
import {
  installControllableGeolocation,
  openCourierWorkWithCustomSocket,
  pushBrowserGeoFix,
} from '../support/courier/courier-location';
import { type OrderStubState, stubCourierOnOrder } from '../support/courier/courier-order';
import { stubOrderLive } from '../support/app-socket';
import { stubSession } from '../support/stub-session';

const [LATITUDE, LONGITUDE] = CITY_CENTER;
const EVENT_PREFIX = '42/couriers,';
const LOCATION_EVENT = `["${SOCKET_EVENTS.LOCATION_UPDATE}"`;

test.use({
  geolocation: { latitude: LATITUDE, longitude: LONGITUDE },
  permissions: ['geolocation'],
});

async function openCabinet(page: Page, isAvailable: boolean, path: string) {
  const state: OrderStubState = {
    order: null,
    profile: {
      isAvailable,
      vehicle: { type: VEHICLE_TYPE.CAR, brand: null, model: null, licensePlate: null },
      activeOrderId: null,
      ratingAverage: null,
      ratingCount: 0,
    },
  };

  await stubSession(page, ROLE.COURIER);
  const socket = await stubOrderLive(page);
  await stubCourierOnOrder(page, state);
  await stubHistory(page, []);
  await page.goto(path);

  return socket;
}

function hasSentPosition(socket: { sent: string[] }): boolean {
  return socket.sent.some(
    (frame) => frame.startsWith(EVENT_PREFIX) && frame.includes(LOCATION_EVENT),
  );
}

test('should send the position from the profile page while the courier is on the line', async ({
  page,
}) => {
  const socket = await openCabinet(page, true, APP_ROUTES.COURIER_PROFILE);

  await expect.poll(() => hasSentPosition(socket)).toBe(true);
});

test('should send no position from the history page while the courier is off the line', async ({
  page,
}) => {
  const socket = await openCabinet(page, false, APP_ROUTES.COURIER_HISTORY);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  expect(hasSentPosition(socket)).toBe(false);
});

test('should show skeleton before location resolves and render courier marker immediately without waiting for socket ack', async ({
  page,
}) => {
  await installControllableGeolocation(page);
  await openCourierWorkWithCustomSocket(page, () => undefined);

  await expect(page.locator(`.${MAP_CLASS.POSITION}`)).toHaveCount(0);
  await pushBrowserGeoFix(page, { latitude: LATITUDE, longitude: LONGITUDE, ageMs: 0 });

  const map = page.getByRole('region', { name: MAP_TEXTS.POSITION_LABEL });
  await expect(map.locator(`.${MAP_CLASS.POSITION_DOT}`)).toBeVisible();
});

test('should render stale cached fix locally without sending it until a fresh fix arrives', async ({
  page,
}) => {
  const sent: string[] = [];
  await installControllableGeolocation(page);
  await openCourierWorkWithCustomSocket(page, (ws, msg) => {
    if (msg.startsWith('40/couriers')) {
      ws.send('40/couriers,{"sid":"e2e-c"}');
    } else if (msg.includes(LOCATION_EVENT)) {
      sent.push(msg);
      const match = /^42\/couriers,(\d+)\[/.exec(msg);
      if (match) {
        ws.send(`43/couriers,${match[1]}[{"ok":true}]`);
      }
    }
  });

  await pushBrowserGeoFix(page, { latitude: LATITUDE, longitude: LONGITUDE, ageMs: 180_000 });
  const map = page.getByRole('region', { name: MAP_TEXTS.POSITION_LABEL });
  await expect(map.locator(`.${MAP_CLASS.POSITION_DOT}`)).toBeVisible();
  expect(sent).toHaveLength(0);

  await pushBrowserGeoFix(page, { latitude: 53.91, longitude: 27.57, ageMs: 0 });
  await expect.poll(() => sent.length).toBe(1);
});

test('should handle external off-shift rejection and stop location sharing cleanly', async ({
  page,
}) => {
  let available = true;
  await installControllableGeolocation(page);
  await openCourierWorkWithCustomSocket(page, (ws, msg) => {
    if (msg.startsWith('40/couriers')) {
      ws.send('40/couriers,{"sid":"e2e-c"}');
    } else if (msg.includes(LOCATION_EVENT)) {
      available = false;
      const match = /^42\/couriers,(\d+)\[/.exec(msg);
      if (match) {
        ws.send(`43/couriers,${match[1]}[{"ok":false,"reason":"off_shift"}]`);
      }
    }
  });
  await page.route('**/api/couriers/me', (route) =>
    route.fulfill({
      json: {
        isAvailable: available,
        vehicle: { type: VEHICLE_TYPE.CAR, brand: 'Skoda', model: 'Octavia', licensePlate: null },
        activeOrderId: null,
      },
    }),
  );

  await pushBrowserGeoFix(page, { latitude: LATITUDE, longitude: LONGITUDE, ageMs: 0 });
  await expect(page.getByRole('button', { name: 'Выйти на линию' })).toBeVisible();
  await expect(page.locator(`.${MAP_CLASS.POSITION_DOT}`)).toHaveCount(0);
});
