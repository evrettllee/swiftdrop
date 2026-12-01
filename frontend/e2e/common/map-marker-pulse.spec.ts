import { expect, test } from '@playwright/test';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { MAP_CLASS, MAP_TEXTS } from '../../src/shared/ui/route-map/map';
import { openLiveOrder, stubLiveOrder } from '../support/live-order';
import {
  assignedOrder,
  awaitingOrder,
  MANAGER_ORDER_ID,
  pushOrderEvent,
  stubManagerOrder,
} from '../support/manager/manager-order';
import {
  expectDelayedPulseBehavior,
  expectPulsePositionedAndCentered,
  expectReducedMotionPulse,
  openCourierOnlineMap,
} from '../support/map-pulse';

const DESKTOP = { width: 1440, height: 900 };
const PICKUP_DOT = `.${MAP_CLASS.DOT_PICKUP}`;
const COURIER_DOT = `.${MAP_CLASS.POSITION_DOT}`;

test('should position search pulse cleanly without opaque flash on client order and survive resize', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const order = await stubLiveOrder(page);
  await openLiveOrder(page, order);

  const map = page.getByRole('region', { name: MAP_TEXTS.VIEW_LABEL });
  await expectPulsePositionedAndCentered(map, PICKUP_DOT);
  await expectDelayedPulseBehavior(map);

  const sidebar = page.locator('aside[data-collapsed]');
  await sidebar.getByRole('button', { name: 'Свернуть меню' }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  await expectPulsePositionedAndCentered(map, PICKUP_DOT);

  await map.getByRole('button', { name: MAP_TEXTS.FULLSCREEN }).click();
  await expect.poll(() => map.evaluate((el) => document.fullscreenElement === el)).toBe(true);
  await expectPulsePositionedAndCentered(map, PICKUP_DOT);

  await map.getByRole('button', { name: MAP_TEXTS.EXIT_FULLSCREEN }).click();
  await expect.poll(() => map.evaluate((el) => document.fullscreenElement === el)).toBe(false);
  await sidebar.getByRole('button', { name: 'Развернуть меню' }).click();
  await expect(sidebar).toHaveCSS('width', '240px');
  await expectPulsePositionedAndCentered(map, PICKUP_DOT);
  await expectDelayedPulseBehavior(map);
});

test('should pulse manager order pickup marker while searching and clear pulse on assignment', async ({
  page,
}) => {
  const confirmed = { ...awaitingOrder(), status: ORDER_STATUS.CONFIRMED };
  const stub = await stubManagerOrder(page, confirmed);
  await page.goto(`/manager/orders/${MANAGER_ORDER_ID}`);

  const map = page.getByRole('region', { name: MAP_TEXTS.VIEW_LABEL });
  await expect(map.locator(`.${MAP_CLASS.POSITION_PULSE}`)).toHaveCount(2);
  await expectPulsePositionedAndCentered(map, PICKUP_DOT);

  stub.order = awaitingOrder();
  pushOrderEvent(stub, MANAGER_ORDER_ID);
  await expect(
    page.getByRole('heading', { name: 'Автоназначение не нашло курьера' }),
  ).toBeVisible();
  await expect(map.locator(`.${MAP_CLASS.POSITION_PULSE}`)).toHaveCount(2);
  await expectDelayedPulseBehavior(map);

  stub.order = assignedOrder();
  pushOrderEvent(stub, MANAGER_ORDER_ID);
  await expect(page.getByRole('heading', { name: /Курьер приедет за посылкой/ })).toBeVisible();
  await expect(map.locator(`.${MAP_CLASS.POSITION_PULSE}`)).toHaveCount(0);
});

test('should position courier online marker pulse cleanly without delayed flash', async ({
  page,
}) => {
  const map = await openCourierOnlineMap(page);
  await page.goto(APP_ROUTES.COURIER_WORK);

  await expect(map).toBeVisible();
  await expectPulsePositionedAndCentered(map, COURIER_DOT);
  await expectDelayedPulseBehavior(map);
});

test('should honor prefers-reduced-motion across searching order and online courier markers', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const order = await stubLiveOrder(page);
  await openLiveOrder(page, order);
  const clientMap = page.getByRole('region', { name: MAP_TEXTS.VIEW_LABEL });
  await expect(clientMap.locator(PICKUP_DOT)).toBeVisible();
  await expectReducedMotionPulse(clientMap);

  await page.unrouteAll();
  const courierMap = await openCourierOnlineMap(page);
  await page.goto(APP_ROUTES.COURIER_WORK);
  await expect(courierMap.locator(COURIER_DOT)).toBeVisible();
  await expectReducedMotionPulse(courierMap);
});
