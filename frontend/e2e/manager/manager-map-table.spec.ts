import { expect, type Page, test } from '@playwright/test';
import {
  lastListRequest,
  lastMapRequest,
  makeCourierFixture,
  MAP_PATH,
  stubCouriersMap,
} from '../support/manager/manager-map';

const DESKTOP = { width: 1440, height: 900 };

function makeManyCouriers() {
  return Array.from({ length: 25 }, (_, index) => {
    const id = index + 1;
    const isUnrated = id === 25;

    return makeCourierFixture(
      id,
      `Курьер ${String(id).padStart(2, '0')}`,
      [53.88 + index * 0.002, 27.52 + index * 0.002],
      {
        vehicleType: index % 2 === 0 ? 'car' : 'foot',
        state: id === 1 ? 'on_order' : id === 2 ? 'offer' : 'free',
        activeOrder: id === 1 ? { orderId: 900 + id, status: 'in_transit' } : null,
        openOfferOrderId: id === 2 ? 950 + id : null,
        ratingAverage: isUnrated ? null : Number((5 - (index % 5) * 0.2).toFixed(1)),
        ratingCount: isUnrated ? 0 : 10 + index,
        positionAgeSec: 10 + id * 3,
      },
    );
  });
}

function table(page: Page) {
  return page.getByRole('table', { name: 'Таблица курьеров на линии' });
}

test('should sort across dataset, paginate, persist page size, and keep map markers independent', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const stub = await stubCouriersMap(page);
  stub.items = makeManyCouriers();
  await page.goto(MAP_PATH);

  await page.getByRole('radiogroup', { name: 'Режим отображения' }).getByRole('radio', { name: 'Таблица' }).click();
  await expect(table(page).getByRole('button', { name: 'Обновление позиции' })).toBeVisible();
  await expect(table(page).locator('tbody tr')).toHaveCount(20);
  const firstRow = table(page).locator('tbody tr', { hasText: 'Курьер 01' });
  const offerRow = table(page).locator('tbody tr', { hasText: 'Курьер 02' });
  const freeRow = table(page).locator('tbody tr', { hasText: 'Курьер 03' });
  await expect(firstRow.getByRole('link', { name: '№901, в пути' })).toHaveAttribute(
    'href',
    '/manager/orders/901',
  );
  await expect(offerRow.getByRole('link', { name: 'Предложение по заказу №952' })).toHaveAttribute(
    'href',
    '/manager/orders/952',
  );
  await expect(freeRow.getByRole('link', { name: /№/ })).toHaveCount(0);
  await expect(freeRow).toContainText('Нет');
  await expect(page.getByText('1–20 из 25')).toBeVisible();
  const mapMarkersCount = await page
    .getByRole('region', { name: 'Карта курьеров на линии' })
    .locator('button')
    .count();
  expect(mapMarkersCount).toBe(0);

  await page.getByRole('button', { name: 'Следующая страница' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(table(page).locator('tbody tr')).toHaveCount(5);

  await table(page).getByRole('button', { name: 'Курьер', exact: true }).click();
  await expect(page).not.toHaveURL(/page=2/);
  await expect(page).toHaveURL(/sort=name%3Aasc/);
  await expect.poll(() => lastListRequest(stub).get('sort')).toBe('name:asc');
  await table(page).getByRole('button', { name: 'Рейтинг' }).click();
  await expect.poll(() => lastListRequest(stub).get('sort')).toBe('rating:desc');
  await expect(table(page).locator('tbody tr').last()).not.toContainText('Курьер 25');

  await table(page).getByRole('button', { name: 'Телефон' }).click();
  await expect.poll(() => lastListRequest(stub).get('sort')).toBe('phone:asc');
  await table(page).getByRole('button', { name: 'Активный заказ' }).click();
  await expect.poll(() => lastListRequest(stub).get('sort')).toBe('activeOrder:asc');

  const mapCallsBeforePaging = stub.requests.length;
  await page.getByRole('combobox', { name: 'Показывать по' }).selectOption('50');
  await expect(table(page).locator('tbody tr')).toHaveCount(25);
  await expect(page.getByText('1–25 из 25')).toBeVisible();
  expect(stub.requests.length).toBe(mapCallsBeforePaging);

  await page.getByRole('radiogroup', { name: 'Режим отображения' }).getByRole('radio', { name: 'Только карта' }).click();
  const markers = page
    .getByRole('region', { name: 'Карта курьеров на линии' })
    .getByRole('button', { name: /, (Свободен|С заказом|Предложение|Нет связи)$/ });
  await expect(markers).toHaveCount(25);
  expect(lastMapRequest(stub).get('limit')).toBeNull();
});

test('should clamp out-of-range page, hide empty pagination controls, and isolate map API failures from table', async ({
  page,
}) => {
  await page.setViewportSize(DESKTOP);
  const stub = await stubCouriersMap(page);
  stub.items = makeManyCouriers();
  await page.goto(`${MAP_PATH}?page=9`);

  await page.getByRole('radiogroup', { name: 'Режим отображения' }).getByRole('radio', { name: 'Таблица' }).click();
  await expect(page).toHaveURL(/page=2/);

  await page.getByRole('searchbox', { name: 'Поиск курьера' }).fill('НетТакогоКурьера');
  await expect(page.getByRole('heading', { name: 'Ничего не найдено' })).toBeVisible();
  await expect(page.getByText(/из 0|Страница 1 из 1/)).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: 'Показывать по' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Очистить поиск' }).click();
  await expect(page).not.toHaveURL(/q=/);
  stub.status = 503;
  stub.listStatus = 200;
  await page.reload();
  await expect(table(page).locator('tbody tr')).toHaveCount(20);
});
