import { expect, test } from '@playwright/test';
import { ROLE } from '../../src/shared/session/auth-user';
import {
  makeRawNotification,
  ROLE_NOTIFICATIONS_ROUTES,
  setupNotificationsStub,
} from '../support/notifications';

const DESKTOP = { width: 1440, height: 900 };

test('should cap preview to 5 items, paginate cursor pages, and filter categories', async ({
  page,
}) => {
  const many = Array.from({ length: 24 }, (_, idx) =>
    makeRawNotification(100 - idx, {
      category: idx % 2 === 0 ? 'orders' : 'support',
      title: `Событие списка №${100 - idx}`,
      payload: idx % 2 === 0 ? { orderId: 400 + idx } : { ticketId: 50 + idx },
      createdAt: new Date(Date.now() - idx * 60_000).toISOString(),
    }),
  );
  await setupNotificationsStub(page, ROLE.CLIENT, many);
  await page.setViewportSize(DESKTOP);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);

  const bell = page.getByRole('button', { name: 'Уведомления: 24', exact: true });
  await bell.click();
  const popover = page.getByRole('dialog', { name: 'Последние уведомления' });
  await expect(popover.locator('button[data-unread]')).toHaveCount(5);
  await page.keyboard.press('Escape');

  await expect(page.locator('main button[data-unread]')).toHaveCount(20);
  await page.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(page.locator('main button[data-unread]')).toHaveCount(24);

  const filterGroup = page.getByRole('group', { name: 'Категории уведомлений' });
  await filterGroup.getByRole('button', { name: 'Поддержка' }).click();
  await expect(page.locator('main button[data-unread]')).toHaveCount(12);
});

test('should render loading, empty, and recoverable error states safely', async ({ page }) => {
  const state = await setupNotificationsStub(page, ROLE.CLIENT, []);
  state.failNextList = true;
  await page.setViewportSize(DESKTOP);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);

  await expect(page.getByText('Не удалось загрузить уведомления')).toBeVisible();
  state.failNextList = false;
  state.listDelayMs = 150;
  await page.getByRole('button', { name: 'Повторить' }).click();
  await expect(page.getByText('Пока нет уведомлений')).toBeVisible();
});

test('should keep item unread and report error when mark-read fails', async ({ page }) => {
  const state = await setupNotificationsStub(page, ROLE.COURIER, [
    makeRawNotification(55, {
      category: 'reviews',
      title: 'Новый отзыв курьера',
      payload: { orderId: 90, reviewId: 5 },
    }),
  ]);
  state.failNextMarkRead = true;
  await page.setViewportSize(DESKTOP);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.COURIER]);

  const row = page.getByRole('button', { name: /Новый отзыв курьера/ });
  await row.click();
  await expect(page).toHaveURL(ROLE_NOTIFICATIONS_ROUTES[ROLE.COURIER]);
  await expect(row).toHaveAttribute('data-unread', 'true');
  await expect(page.getByRole('button', { name: 'Уведомления: 1' })).toBeVisible();

  state.failNextMarkRead = false;
  await row.click();
  await expect(page).toHaveURL('/courier/reviews');
});
