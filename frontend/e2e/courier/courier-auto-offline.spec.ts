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
import { MAP_CLASS } from '../../src/shared/ui/route-map/map';
import { stubOrderLive } from '../support/app-socket';
import {
  installControllableGeolocation,
  pushBrowserGeoFix,
  stubCourierWorkRoutes,
} from '../support/courier/courier-location';

const [LATITUDE, LONGITUDE] = CITY_CENTER;
const AUTO_OFFLINE_AT = '2026-12-06T12:15:00.000Z';
const NOTICE_TITLE = 'Вы сняты с линии';
const NOTICE_TEXT =
  'Мы долго не получали вашу геопозицию. Чтобы снова получать заказы, выйдите на линию.';
const PROFILE_URL = `**${API_BASE_PATH}${COURIERS_API_PATHS.ME}`;
const AVAILABILITY_URL = `**${API_BASE_PATH}${COURIERS_API_PATHS.AVAILABILITY}`;
const BASE_PROFILE: CourierMe = {
  isAvailable: true,
  vehicle: { type: VEHICLE_TYPE.CAR, brand: 'Skoda', model: 'Octavia', licensePlate: null },
  activeOrderId: null,
  ratingAverage: null,
  ratingCount: 0,
  autoOfflineAt: null,
};

async function mountCourierWithState(page: Page, state: { profile: CourierMe }) {
  await installControllableGeolocation(page);
  await stubCourierWorkRoutes(page, state.profile);
  const socket = await stubOrderLive(page);
  await page.route(PROFILE_URL, (route) => route.fulfill({ json: state.profile }));
  await page.route(AVAILABILITY_URL, async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { isAvailable: boolean };
    state.profile = { ...state.profile, isAvailable: body.isAvailable, autoOfflineAt: null };
    await route.fulfill({ json: state.profile });
  });
  await page.goto(APP_ROUTES.COURIER_WORK);
  return socket;
}

test('should sync automatic offline, clear stale location, ignore delayed geo, and notify once', async ({
  page,
}) => {
  const state = { profile: { ...BASE_PROFILE } };
  const socket = await mountCourierWithState(page, state);
  await pushBrowserGeoFix(page, { latitude: LATITUDE, longitude: LONGITUDE, ageMs: 0 });
  await expect(page.locator(`.${MAP_CLASS.POSITION_DOT}`)).toBeVisible();
  const sentBeforeOffline = socket.sent.filter((f) => f.includes(SOCKET_EVENTS.LOCATION_UPDATE)).length;

  state.profile = { ...state.profile, isAvailable: false, autoOfflineAt: AUTO_OFFLINE_AT };
  socket.push(SOCKET_EVENTS.COURIER_AUTO_OFFLINE, { autoOfflineAt: AUTO_OFFLINE_AT });

  await expect(page.getByRole('button', { name: 'Выйти на линию' })).toBeVisible();
  await expect(page.locator(`.${MAP_CLASS.POSITION}`)).toHaveCount(0);
  await expect(page.getByText(NOTICE_TITLE)).toBeVisible();
  await expect(page.getByText(NOTICE_TEXT)).toBeVisible();

  await page.evaluate(
    (payload) => window.dispatchEvent(new CustomEvent('swiftdrop-push-geo', { detail: payload })),
    { latitude: LATITUDE + 0.01, longitude: LONGITUDE + 0.01, ageMs: 0 },
  );
  await page.waitForTimeout(300);
  expect(socket.sent.filter((f) => f.includes(SOCKET_EVENTS.LOCATION_UPDATE)).length).toBe(
    sentBeforeOffline,
  );
  await expect(page.getByRole('button', { name: 'Выйти на линию' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('button', { name: 'Выйти на линию' })).toBeVisible();
  await expect(page.getByText(NOTICE_TITLE)).toHaveCount(0);
});

test('should show notice once on reopening after missed socket event and allow manual return', async ({
  page,
}) => {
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
  const state: { profile: CourierMe } = {
    profile: { ...BASE_PROFILE, isAvailable: false, autoOfflineAt: AUTO_OFFLINE_AT },
  };
  await stubCourierWorkRoutes(page, state.profile);
  await stubOrderLive(page);
  await page.route(PROFILE_URL, (route) => route.fulfill({ json: state.profile }));
  await page.route(AVAILABILITY_URL, async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { isAvailable: boolean };
    state.profile = { ...state.profile, isAvailable: body.isAvailable, autoOfflineAt: null };
    await route.fulfill({ json: state.profile });
  });
  await page.goto(APP_ROUTES.COURIER_WORK);

  await expect(page.getByRole('button', { name: 'Выйти на линию' })).toBeVisible();
  await expect(page.getByText(NOTICE_TITLE)).toBeVisible();
  await expect(page.getByText(NOTICE_TEXT)).toBeVisible();

  await page.reload();
  await expect(page.getByText(NOTICE_TITLE)).toHaveCount(0);

  await page.getByRole('button', { name: 'Выйти на линию' }).click();
  await expect(page.getByRole('button', { name: 'Уйти с линии' })).toBeVisible();
  await expect(page.getByText(NOTICE_TITLE)).toHaveCount(0);
});

test('should never show automatic offline notice after manual offline transition', async ({
  page,
}) => {
  const state = { profile: { ...BASE_PROFILE } };
  await mountCourierWithState(page, state);
  await pushBrowserGeoFix(page, { latitude: LATITUDE, longitude: LONGITUDE, ageMs: 0 });

  await page.getByRole('button', { name: 'Уйти с линии' }).click();
  await expect(page.getByRole('button', { name: 'Выйти на линию' })).toBeVisible();
  await expect(page.getByText(NOTICE_TITLE)).toHaveCount(0);
});
