import { expect, test } from '@playwright/test';
import { SOCKET_EVENTS } from '../../src/shared/realtime/socket-events';
import { ROLE } from '../../src/shared/session/auth-user';
import { expectNoOverflow } from '../support/collapsible-sidebar';
import {
  makeRawNotification,
  ROLE_NOTIFICATIONS_ROUTES,
  setupNotificationsStub,
} from '../support/notifications';

const DESKTOP = { width: 1440, height: 900 };
const TABLET = { width: 768, height: 1024 };
const MOBILE = { width: 375, height: 844 };
const MOBILE_NARROW = { width: 320, height: 720 };
const INLINE_TOLERANCE_PX = 12;
const SEARCH_PLACEHOLDER = 'Поиск уведомлений…';
const DAY_MS = 24 * 60 * 60 * 1000;

test('should filter via backend params, search unloaded pages, group by date, sort both ways, and keep bell heading on one line', async ({
  page,
}) => {
  const now = Date.now();
  const many = Array.from({ length: 24 }, (_, idx) => {
    const id = 100 - idx;
    const isTarget = id === 77;
    return makeRawNotification(id, {
      category: id % 2 === 0 ? 'orders' : 'support',
      title: isTarget ? 'Специальный заказ клиента' : `Событие списка #${id}`,
      body: isTarget ? 'Передан курьеру на доставку' : `Описание #${id}`,
      payload: isTarget ? { orderId: 48213 } : { ticketId: id },
      isRead: id % 3 === 0,
      readAt: id % 3 === 0 ? new Date(now - idx * 60_000).toISOString() : null,
      createdAt: new Date(
        now - (idx >= 22 ? 2 * DAY_MS : idx < 2 ? 1000 : DAY_MS + idx * 1000),
      ).toISOString(),
    });
  });

  const state = await setupNotificationsStub(page, ROLE.CLIENT, many);
  await page.setViewportSize(DESKTOP);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);

  const headings = page.locator('main section h2');
  await expect(headings.first()).toHaveText('Сегодня');
  await expect(headings.nth(1)).toHaveText('Вчера');

  const mainSectionBox = await page.locator('main section').boundingBox();
  expect(mainSectionBox?.width ?? 0).toBeGreaterThan(950);

  const bell = page.getByRole('button', { name: /Уведомления:/ });
  await bell.click();
  const popover = page.getByRole('dialog', { name: 'Последние уведомления' });
  const headingBox = await popover
    .getByRole('heading', { name: 'Последние уведомления' })
    .boundingBox();
  const popoverBox = await popover.boundingBox();
  expect(headingBox?.height ?? 99).toBeLessThan(32);
  expect(popoverBox?.width ?? 0).toBeGreaterThanOrEqual(420);
  expect(popoverBox?.x ?? -1).toBeGreaterThanOrEqual(8);
  await page.keyboard.press('Escape');

  const searchInput = page.getByLabel('Поиск уведомлений');
  await expect(searchInput).toHaveAttribute('placeholder', SEARCH_PLACEHOLDER);
  expect(await searchInput.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await searchInput.fill('#48213');
  await expect(page.getByText('Специальный заказ клиента')).toBeVisible();
  await expect(page.locator('main button[data-unread]')).toHaveCount(1);

  await page.getByLabel('Очистить поиск').click();
  await page.getByLabel('Сортировка', { exact: true }).selectOption('createdAt:asc');
  await expect(page.locator('main section h2').first()).not.toHaveText('Сегодня');

  await page.getByLabel('Статус', { exact: true }).selectOption('unread');
  await page
    .getByRole('group', { name: 'Категории уведомлений' })
    .getByRole('button', { name: 'Поддержка', exact: true })
    .click();
  const globalUnreadBefore = await page
    .getByRole('button', { name: /Уведомления:/ })
    .getAttribute('aria-label');

  const liveMatch = makeRawNotification(901, {
    category: 'support',
    title: 'Новый ответ поддержки',
    createdAt: new Date().toISOString(),
  });
  state.items.unshift(liveMatch);
  state.socket.push(SOCKET_EVENTS.NOTIFICATION_NEW, { notification: liveMatch });
  const globalUnreadAfter = await page
    .getByRole('button', { name: /Уведомления:/ })
    .getAttribute('aria-label');
  expect(globalUnreadAfter).not.toBe(globalUnreadBefore);

  await page.getByLabel('Поиск уведомлений').fill('несуществующий-запрос-xyz');
  await expect(page.getByText('Ничего не найдено')).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить фильтры' }).first().click();
  await expect(page.locator('main button[data-unread]')).toHaveCount(20);
});

test('should keep search full-width on mobile row, inline on tablet, and combine search with filters', async ({
  page,
}) => {
  const items = [
    makeRawNotification(1, { category: 'orders', isRead: false }),
    makeRawNotification(2, { category: 'support', isRead: true, readAt: new Date().toISOString() }),
  ];
  await setupNotificationsStub(page, ROLE.CLIENT, items);
  await page.setViewportSize(TABLET);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);
  const searchInput = page.getByLabel('Поиск уведомлений');
  const filterButton = page.getByRole('button', { name: /Фильтры/ });
  await expect(searchInput).toHaveAttribute('placeholder', SEARCH_PLACEHOLDER);
  expect(await searchInput.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const tabletSearchBox = await searchInput.boundingBox();
  const tabletFilterBox = await filterButton.boundingBox();
  expect(Math.abs((tabletFilterBox?.y ?? 0) - (tabletSearchBox?.y ?? 99))).toBeLessThan(
    INLINE_TOLERANCE_PX,
  );

  for (const viewport of [MOBILE, MOBILE_NARROW]) {
    await page.setViewportSize(viewport);
    await expectNoOverflow(page, viewport.width);
    await expect(searchInput).toHaveAttribute('placeholder', SEARCH_PLACEHOLDER);
    expect(await searchInput.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const mobileSearchBox = await searchInput.boundingBox();
    const mobileFilterBox = await filterButton.boundingBox();
    expect(mobileFilterBox?.y ?? 0).toBeGreaterThanOrEqual(
      (mobileSearchBox?.y ?? 0) + (mobileSearchBox?.height ?? 0),
    );
  }

  await searchInput.fill('Событие №2');
  await filterButton.click();
  const sheet = page.getByRole('dialog', { name: 'Фильтры и сортировка' });
  await expect(sheet).toBeVisible();
  await sheet.getByRole('button', { name: 'Прочитанные', exact: true }).click();
  await sheet.getByRole('button', { name: 'Применить', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.locator('main button[data-unread]')).toHaveCount(1);
  await expectNoOverflow(page, MOBILE_NARROW.width);
});
