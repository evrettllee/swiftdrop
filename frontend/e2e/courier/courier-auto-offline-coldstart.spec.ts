import { expect, type Page, test } from '@playwright/test';
import {
  COURIERS_API_PATHS,
  type CourierMe,
  VEHICLE_TYPE,
} from '../../src/shared/api/endpoints/courier';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { CITY_CENTER } from '../../src/shared/config/map';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { stubOrderLive } from '../support/app-socket';
import { stubCourierWorkRoutes } from '../support/courier/courier-location';

const [LATITUDE, LONGITUDE] = CITY_CENTER;
const AUTO_OFFLINE_AT = '2026-12-06T14:25:00.000Z';
const NOTICE_TITLE = 'Вы сняты с линии';
const NOTICE_TEXT =
  'Мы долго не получали вашу геопозицию. Чтобы снова получать заказы, выйдите на линию.';

async function installGeoStub(page: Page) {
  await page.addInitScript(
    ({ latitude, longitude }) => {
      navigator.geolocation.getCurrentPosition = (success) =>
        success({
          coords: {
            latitude,
            longitude,
            accuracy: 10,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
            toJSON: () => ({}),
          },
          timestamp: Date.now(),
          toJSON: () => ({}),
        });
      navigator.geolocation.watchPosition = () => 1;
    },
    { latitude: LATITUDE, longitude: LONGITUDE },
  );
}

async function bindCourierBackend(page: Page, state: { profile: CourierMe }) {
  await installGeoStub(page);
  await stubCourierWorkRoutes(page, state.profile);
  const socket = await stubOrderLive(page);
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.ME}`, (route) =>
    route.fulfill({ json: state.profile }),
  );
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.AVAILABILITY}`, async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { isAvailable: boolean };
    state.profile = { ...state.profile, isAvailable: body.isAvailable, autoOfflineAt: null };
    await route.fulfill({ json: state.profile });
  });

  return socket;
}

test('should recover authoritative offline state and notify once on cold start after all tabs close', async ({
  context,
}) => {
  const state: { profile: CourierMe } = {
    profile: {
      isAvailable: false,
      vehicle: { type: VEHICLE_TYPE.CAR, brand: 'Skoda', model: 'Octavia', licensePlate: null },
      activeOrderId: null,
      ratingAverage: null,
      ratingCount: 0,
      autoOfflineAt: null,
    },
  };

  const tab1 = await context.newPage();
  await bindCourierBackend(tab1, state);
  await tab1.goto(APP_ROUTES.COURIER_WORK);
  await tab1.getByRole('button', { name: 'Выйти на линию' }).click();
  await expect(tab1.getByRole('button', { name: 'Уйти с линии' })).toBeVisible();
  await tab1.close();

  state.profile = { ...state.profile, isAvailable: false, autoOfflineAt: AUTO_OFFLINE_AT };

  const tab2 = await context.newPage();
  const socket2 = await bindCourierBackend(tab2, state);
  await tab2.goto(APP_ROUTES.COURIER_WORK);

  await expect(tab2.getByRole('heading', { name: 'Вы не на линии' })).toBeVisible();
  await expect(tab2.getByRole('button', { name: 'Выйти на линию' })).toBeVisible();
  await expect(tab2.getByText(NOTICE_TITLE)).toBeVisible();
  await expect(tab2.getByText(NOTICE_TEXT)).toBeVisible();
  await tab2.waitForTimeout(250);
  expect(socket2.sent.filter((f) => f.includes(SOCKET_EVENTS.LOCATION_UPDATE))).toHaveLength(0);

  await tab2.reload();
  await expect(tab2.getByText(NOTICE_TITLE)).toHaveCount(0);

  await tab2.getByRole('button', { name: 'Выйти на линию' }).click();
  await expect(tab2.getByRole('button', { name: 'Уйти с линии' })).toBeVisible();
  await tab2.reload();
  await expect(tab2.getByText(NOTICE_TITLE)).toHaveCount(0);
});
