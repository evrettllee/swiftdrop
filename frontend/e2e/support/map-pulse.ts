import { expect, type Locator, type Page } from '@playwright/test';
import { COURIERS_API_PATHS, VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { COURIER_OFFERS_API_PATHS } from '../../src/shared/api/endpoints/courier-offer';
import { API_BASE_PATH } from '../../src/shared/api/request-config';
import { CITY_CENTER } from '../../src/shared/config/map';
import { MAP_CLASS, MAP_TEXTS } from '../../src/shared/ui/route-map/map';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from './app-socket';
import { stubHistory } from './courier/courier-history';
import { stubCourierOnOrder } from './courier/courier-order';
import { stubMapbox } from './mapbox';
import { stubSession } from './stub-session';

const CENTER_TOLERANCE_PX = 1.5;

export async function openCourierOnlineMap(page: Page): Promise<Locator> {
  const [latitude, longitude] = CITY_CENTER;
  await page.context().grantPermissions(['geolocation']);
  await page.context().setGeolocation({ latitude, longitude });
  await stubMapbox(page);
  await stubSession(page, ROLE.COURIER);
  await stubOrderLive(page);
  await stubCourierOnOrder(page, {
    order: null,
    profile: {
      isAvailable: true,
      vehicle: {
        type: VEHICLE_TYPE.CAR,
        brand: 'Skoda',
        model: 'Octavia',
        licensePlate: '1234 AB-7',
      },
      activeOrderId: null,
      ratingAverage: null,
      ratingCount: 0,
    },
  });
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.STATS_TODAY}`, (route) =>
    route.fulfill({
      json: {
        delivered: 0,
        distanceKm: 0,
        offersReceived: 0,
        offersAccepted: 0,
        rating: null,
        ratingCount: 0,
      },
    }),
  );
  await page.route(`**${API_BASE_PATH}${COURIER_OFFERS_API_PATHS.CURRENT}`, (route) =>
    route.fulfill({ json: { offer: null } }),
  );
  await stubHistory(page, []);

  return page.getByRole('region', { name: MAP_TEXTS.POSITION_LABEL });
}

export async function expectPulsePositionedAndCentered(
  map: Locator,
  anchorSelector: string,
): Promise<void> {
  const marker = map.locator(`.${MAP_CLASS.POSITION}`).first();
  await expect(marker).toBeVisible();
  await expect(marker).toHaveCSS('position', 'absolute');

  const anchor = map.locator(anchorSelector).first();
  await expect(anchor).toBeVisible();
  await expect
    .poll(async () => {
      const markerBox = await marker.boundingBox();
      const anchorBox = await anchor.boundingBox();
      if (markerBox === null || anchorBox === null) {
        return 999;
      }
      const dx = markerBox.x + markerBox.width / 2 - (anchorBox.x + anchorBox.width / 2);
      const dy = markerBox.y + markerBox.height / 2 - (anchorBox.y + anchorBox.height / 2);
      return Math.hypot(dx, dy);
    })
    .toBeLessThanOrEqual(CENTER_TOLERANCE_PX);
}

export async function expectDelayedPulseBehavior(map: Locator): Promise<void> {
  const earlyRing = map.locator(
    `.${MAP_CLASS.POSITION_PULSE}:not(.${MAP_CLASS.POSITION_PULSE_LATE})`,
  );
  const lateRing = map.locator(`.${MAP_CLASS.POSITION_PULSE_LATE}`);
  await expect(earlyRing).toHaveCount(1);
  await expect(lateRing).toHaveCount(1);

  const phases = await lateRing.evaluate(
    (lateElement, { earlySelector }) => {
      const marker = lateElement.parentElement;
      const earlyElement = marker?.querySelector(earlySelector) ?? null;
      const lateAnim = lateElement.getAnimations()[0];
      const earlyAnim = earlyElement?.getAnimations()[0];
      if (lateAnim === undefined || earlyAnim === undefined || earlyElement === null) {
        return null;
      }

      earlyAnim.pause();
      lateAnim.pause();

      earlyAnim.currentTime = 0;
      lateAnim.currentTime = 200;
      const earlyAtStart = getComputedStyle(earlyElement).opacity;
      const lateAtDelay = getComputedStyle(lateElement).opacity;

      lateAnim.currentTime = 1100;
      const lateAfterDelay = getComputedStyle(lateElement).opacity;
      const lateTransformAfterDelay = getComputedStyle(lateElement).transform;

      earlyAnim.play();
      lateAnim.play();

      return {
        earlyAtStart: Number(earlyAtStart),
        lateAtDelay: Number(lateAtDelay),
        lateAfterDelay: Number(lateAfterDelay),
        lateTransformAfterDelay,
      };
    },
    { earlySelector: `.${MAP_CLASS.POSITION_PULSE}:not(.${MAP_CLASS.POSITION_PULSE_LATE})` },
  );

  expect(phases).not.toBeNull();
  if (phases !== null) {
    expect(phases.earlyAtStart).toBeCloseTo(0.35, 2);
    expect(phases.lateAtDelay).toBe(0);
    expect(phases.lateAfterDelay).toBeGreaterThan(0);
    expect(phases.lateAfterDelay).toBeLessThanOrEqual(0.35);
    expect(phases.lateTransformAfterDelay).not.toBe('none');
  }
}

export async function expectReducedMotionPulse(map: Locator): Promise<void> {
  const earlyRing = map.locator(
    `.${MAP_CLASS.POSITION_PULSE}:not(.${MAP_CLASS.POSITION_PULSE_LATE})`,
  );
  const lateRing = map.locator(`.${MAP_CLASS.POSITION_PULSE_LATE}`);
  await expect(earlyRing).toHaveCount(1);
  await expect(earlyRing).toHaveCSS('animation-name', 'none');
  await expect(earlyRing).toHaveCSS('opacity', '0.15');
  await expect(earlyRing).toHaveCSS('transform', 'matrix(3, 0, 0, 3, 0, 0)');
  await expect(lateRing).toHaveCSS('display', 'none');
}
