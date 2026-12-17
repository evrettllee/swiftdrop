import { expect, type Page, test } from '@playwright/test';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import {
  makeCourierFixture,
  MAP_PATH,
  mapCouriers,
  pushLocation,
  stubCouriersMap,
} from '../support/manager/manager-map';
import { attachMapZoneRoutes, boxesOverlap } from '../support/manager/manager-map-zones';
import { stubZones, ZONES_PATH } from '../support/manager/manager-zones';

const mapRegion = (page: Page) => page.getByRole('region', { name: 'Карта курьеров на линии' });
const zoneButton = (page: Page) =>
  mapRegion(page).getByRole('button', { name: 'Зоны обслуживания' });
const zonePaths = (page: Page) => mapRegion(page).locator('path.map-zone');
const legend = (page: Page) =>
  mapRegion(page).locator('span', { hasText: 'Нет связи' }).locator('..');

test('should keep zones disabled initially, load lazily, cache unchanged polygons, and ignore courier ticks', async ({
  page,
}) => {
  const mapStub = await stubCouriersMap(page);
  const zonesStub = await attachMapZoneRoutes(page, mapStub);
  await page.goto(MAP_PATH);

  const toggle = zoneButton(page);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(zonePaths(page)).toHaveCount(0);
  expect(zonesStub.listRequests).toBe(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(zonePaths(page)).toHaveCount(3);
  await expect.poll(() => zonesStub.listRequests).toBe(1);
  expect([...zonesStub.zoneRequests].toSorted((a, b) => a - b)).toEqual([1, 3, 4]);

  pushLocation(mapStub, 1, 53.914, 27.558);
  await page.waitForTimeout(300);
  expect(zonesStub.zoneRequests).toHaveLength(3);

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(zonePaths(page)).toHaveCount(0);

  await toggle.click();
  await expect(zonePaths(page)).toHaveCount(3);
  expect(zonesStub.zoneRequests).toHaveLength(3);

  zonesStub.zones = zonesStub.zones.map((zone) =>
    zone.id === 1 ? { ...zone, isActive: false, updatedAt: '2026-10-29T09:00:00.000Z' } : zone,
  );
  zonesStub.socket.push(SOCKET_EVENTS.STAFF_ZONE, { zoneId: 1 });
  await expect(zonePaths(page)).toHaveCount(2);
});

test('should keep selection, camera, route, filters, and markers clickable when toggling zones', async ({
  page,
}) => {
  const mapStub = await stubCouriersMap(page);
  await attachMapZoneRoutes(page, mapStub);
  await page.goto(`${MAP_PATH}?state=on_order&courier=2`);

  await expect(page.getByRole('region', { name: 'Курьер Андрей Король' })).toBeVisible();
  await expect(mapRegion(page).locator('path.route-line')).toHaveCount(2);

  const marker = mapRegion(page).getByRole('button', { name: 'Андрей Король, С заказом' });
  const boxBefore = await marker.boundingBox();

  await zoneButton(page).focus();
  await page.keyboard.press('Enter');
  await expect(zonePaths(page)).toHaveCount(3);
  expect(await marker.boundingBox()).toEqual(boxBefore);
  await expect(page.getByRole('region', { name: 'Курьер Андрей Король' })).toBeVisible();
  await expect(mapRegion(page).locator('path.route-line')).toHaveCount(2);
  await expect(page).toHaveURL(/state=on_order/);

  await page
    .getByRole('radiogroup', { name: 'Режим отображения' })
    .getByRole('radio', { name: 'Только карта' })
    .click();
  await expect(zoneButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(zonePaths(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'Закрыть' }).click();
  await marker.click();
  await expect(page.getByRole('region', { name: 'Курьер Андрей Король' })).toBeVisible();

  const beforeFs = await marker.boundingBox();
  expect(beforeFs).not.toBeNull();
  const isFullscreen = () => mapRegion(page).evaluate((el) => document.fullscreenElement === el);
  await mapRegion(page).getByRole('button', { name: 'На весь экран' }).click();
  await expect.poll(isFullscreen).toBe(true);
  await expect(zoneButton(page)).toBeVisible();
  await expect(zoneButton(page)).toHaveAttribute('aria-pressed', 'true');
  await mapRegion(page).getByRole('button', { name: 'Свернуть' }).click();
  await expect.poll(isFullscreen).toBe(false);
  await expect.poll(() => marker.boundingBox()).toEqual(beforeFs);
});

test('should hide legend when anchored courier panel opens and keep attribution visible', async ({
  page,
}) => {
  const mapStub = await stubCouriersMap(page);
  mapStub.items = [
    ...mapCouriers(),
    makeCourierFixture(6, 'Без Координат', null, { state: 'no_signal', phone: null }),
  ];
  await attachMapZoneRoutes(page, mapStub);
  await page.goto(MAP_PATH);

  await expect(legend(page)).toBeVisible();
  await mapRegion(page).getByRole('button', { name: 'Андрей Король, С заказом' }).click();
  await expect(legend(page)).toHaveCount(0);
  const card = page.getByRole('region', { name: 'Курьер Андрей Король' });
  const attribution = mapRegion(page).locator('.leaflet-control-attribution');
  await expect(attribution).toBeVisible();
  expect(boxesOverlap(await card.boundingBox(), await attribution.boundingBox())).toBe(false);

  await page.getByRole('button', { name: 'Закрыть' }).click();
  await expect(legend(page)).toBeVisible();

  await page
    .getByRole('region', { name: 'Курьеры на линии' })
    .getByRole('button', { name: /Без Координат/ })
    .click();
  await expect(legend(page)).toBeVisible();
});

test('should recover from zone failure on retry without exposing control on unrelated maps', async ({
  page,
}) => {
  const mapStub = await stubCouriersMap(page);
  const zonesStub = await attachMapZoneRoutes(page, mapStub);
  zonesStub.failingZoneIds.add(4);
  await page.goto(MAP_PATH);

  await zoneButton(page).click();
  await expect(mapRegion(page).getByText('Показаны не все зоны обслуживания')).toBeVisible();
  await expect(zonePaths(page)).toHaveCount(2);

  zonesStub.failingZoneIds.clear();
  await mapRegion(page).getByRole('button', { name: 'Повторить' }).click();
  await expect(zonePaths(page)).toHaveCount(3);
  await expect(mapRegion(page).getByText('Показаны не все зоны обслуживания')).toHaveCount(0);
  expect(zonesStub.zoneRequests.filter((id) => id === 1)).toHaveLength(1);

  await stubZones(page);
  await page.goto(ZONES_PATH);
  await expect(
    page
      .getByRole('region', { name: 'Карта зон обслуживания' })
      .getByRole('button', { name: 'Зоны обслуживания' }),
  ).toHaveCount(0);
});
