import { expect, type Page } from '@playwright/test';
import {
  COURIERS_API_PATHS,
  type CourierMe,
  VEHICLE_TYPE,
} from '../../../src/shared/api/endpoints/courier';
import { COURIER_OFFERS_API_PATHS } from '../../../src/shared/api/endpoints/courier-offer';
import { API_BASE_PATH } from '../../../src/shared/api/request-config';
import { APP_ROUTES } from '../../../src/shared/routes/app-routes';
import { ROLE } from '../../../src/shared/session/auth-user';
import { stubHistory } from './courier-history';
import { stubCourierOnOrder } from './courier-order';
import { stubMapbox } from '../mapbox';
import { stubSession } from '../stub-session';

export type GeoFixPayload = {
  latitude: number;
  longitude: number;
  ageMs: number;
};

export async function installControllableGeolocation(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const watchCallbacks: PositionCallback[] = [];
    const buildPosition = (lat: number, lng: number, ageMs: number): GeolocationPosition => ({
      coords: {
        latitude: lat,
        longitude: lng,
        accuracy: 10,
        altitude: null,
        altitudeAccuracy: null,
        heading: null,
        speed: null,
        toJSON: () => ({}),
      },
      timestamp: Date.now() - ageMs,
      toJSON: () => ({}),
    });
    window.addEventListener('swiftdrop-push-geo', (event) => {
      if (!(event instanceof CustomEvent)) return;
      const { latitude, longitude, ageMs } = event.detail as GeoFixPayload;
      const pos = buildPosition(latitude, longitude, ageMs);
      watchCallbacks.forEach((cb) => cb(pos));
    });
    navigator.geolocation.watchPosition = (success) => {
      watchCallbacks.push(success);
      return 1;
    };
    navigator.geolocation.getCurrentPosition = () => undefined;
  });
}

export async function pushBrowserGeoFix(page: Page, detail: GeoFixPayload): Promise<void> {
  await expect(page.getByRole('button', { name: 'Уйти с линии' })).toBeVisible();
  await page.evaluate(
    (payload) => window.dispatchEvent(new CustomEvent('swiftdrop-push-geo', { detail: payload })),
    detail,
  );
}

export async function stubCourierWorkRoutes(page: Page, profile: CourierMe): Promise<void> {
  await stubMapbox(page);
  await stubSession(page, ROLE.COURIER);
  await stubCourierOnOrder(page, { order: null, profile });
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.STATS_TODAY}`, (route) =>
    route.fulfill({
      json: { delivered: 0, distanceKm: 0, offersReceived: 0, offersAccepted: 0, rating: null },
    }),
  );
  await page.route(`**${API_BASE_PATH}${COURIER_OFFERS_API_PATHS.CURRENT}`, (route) =>
    route.fulfill({ json: { offer: null } }),
  );
  await stubHistory(page, []);
}

export async function openCourierWorkWithCustomSocket(
  page: Page,
  onSocketMessage: (ws: { send: (data: string) => void }, msg: string) => void,
  profile: CourierMe = {
    isAvailable: true,
    vehicle: { type: VEHICLE_TYPE.CAR, brand: 'Skoda', model: 'Octavia', licensePlate: null },
    activeOrderId: null,
    ratingAverage: null,
    ratingCount: 0,
  },
): Promise<void> {
  await stubCourierWorkRoutes(page, profile);
  await page.routeWebSocket('**/api/socket.io/**', (ws) => {
    ws.send('0{"sid":"e2e","upgrades":[],"pingInterval":25000,"pingTimeout":20000}');
    ws.onMessage((msg) => {
      if (typeof msg === 'string') {
        onSocketMessage(ws, msg);
      }
    });
  });
  await page.goto(APP_ROUTES.COURIER_WORK);
  await expect(page.getByRole('button', { name: 'Уйти с линии' })).toBeVisible();
}
