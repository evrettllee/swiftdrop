import { expect, test } from '@playwright/test';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { STAFF_COURIER_EVENT_KIND } from '../../src/shared/realtime/staff-events';
import {
  MAP_PATH,
  pushCourierOnline,
  pushLocation,
  stubCouriersMap,
} from '../support/manager/manager-map';

const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 375, height: 844 };

test('should remove courier from map, list, table, and selection when courier goes offline', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const stub = await stubCouriersMap(page);
  await page.goto(`${MAP_PATH}?courier=1`);

  const card = page.getByRole('region', { name: 'Курьер Алина Гордей' });
  const map = page.getByRole('region', { name: 'Карта курьеров на линии' });
  await expect(card).toBeVisible();
  await expect(map.getByRole('button', { name: 'Алина Гордей, Свободен' })).toBeVisible();

  stub.items = stub.items.filter((item) => item.courierId !== 1);
  stub.socket.push(SOCKET_EVENTS.STAFF_COURIER, {
    courierId: 1,
    kind: STAFF_COURIER_EVENT_KIND.OFFLINE,
  });

  await expect(card).toHaveCount(0);
  await expect(map.getByRole('button', { name: /Алина Гордей/ })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Курьеры на линии' })).not.toContainText(
    'Алина Гордей',
  );

  await page.getByRole('radiogroup', { name: 'Режим отображения' }).getByRole('radio', { name: 'Таблица' }).click();
  await expect(page.getByRole('table')).not.toContainText('Алина Гордей');
});

test('should purge cached live coordinates on offline event so returning courier waits for fresh location', async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  const stub = await stubCouriersMap(page);
  await page.goto(MAP_PATH);

  const originalCourier = stub.items.find((item) => item.courierId === 1)!;
  pushLocation(stub, 1, 53.912, 27.561);
  await expect(page.getByRole('region', { name: 'Карта курьеров на линии' }).getByRole('button', { name: 'Алина Гордей, Свободен' })).toBeVisible();

  stub.items = stub.items.filter((item) => item.courierId !== 1);
  stub.socket.push(SOCKET_EVENTS.STAFF_COURIER, {
    courierId: 1,
    kind: STAFF_COURIER_EVENT_KIND.OFFLINE,
  });
  await expect(
    page.getByRole('region', { name: 'Карта курьеров на линии' }).getByRole('button', { name: /Алина Гордей/ }),
  ).toHaveCount(0);

  stub.items = [
    ...stub.items,
    { ...originalCourier, lat: null, lng: null, positionAt: null, positionAgeSec: null },
  ];
  pushCourierOnline(stub, 1);

  await page.getByRole('radiogroup', { name: 'Режим отображения' }).getByRole('radio', { name: 'Список' }).click();
  const row = page
    .getByRole('region', { name: 'Курьеры на линии' })
    .getByRole('listitem')
    .filter({ hasText: 'Алина Гордей' });
  await expect(row).toContainText('Нет связи');
  await expect(row).toContainText('Нет координат');
});
