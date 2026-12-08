import { expect, test } from '@playwright/test';
import { ROLE } from '../../src/shared/session/auth-user';
import { expectNoOverflow } from '../support/collapsible-sidebar';
import {
  makeRawNotification,
  ROLE_NOTIFICATIONS_ROUTES,
  setupNotificationsStub,
} from '../support/notifications';

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 375, height: 844 };

test('should select notifications, mark selected read under unread filter, clear on filter change, and keep bell preview free of selection checkboxes', async ({
  page,
}) => {
  const items = [
    makeRawNotification(3, { title: 'Третье событие', category: 'orders', isRead: false }),
    makeRawNotification(2, { title: 'Второе событие', category: 'orders', isRead: false }),
    makeRawNotification(1, { title: 'Первое событие', category: 'support', isRead: false }),
  ];

  const state = await setupNotificationsStub(page, ROLE.CLIENT, items);
  await page.setViewportSize(DESKTOP);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);

  await expect(page.locator('main input[type="checkbox"]')).toHaveCount(0);

  await page.getByRole('button', { name: 'Уведомления: 3', exact: true }).click();
  const popover = page.getByRole('dialog', { name: 'Последние уведомления' });
  await expect(popover.locator('input[type="checkbox"]')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByLabel('Статус', { exact: true }).selectOption('unread');
  await page.getByRole('button', { name: 'Выбрать', exact: true }).click();

  const bar = page.getByRole('region', { name: 'Массовые действия с уведомлениями' });
  await expect(bar).toBeVisible();
  await expect(bar.getByText('Выбрано: 0')).toBeVisible();
  await expect(bar.getByRole('button', { name: 'Прочитать выбранные' })).toBeDisabled();

  await page.getByRole('button', { name: /Третье событие/ }).click();
  await page.getByRole('button', { name: /Первое событие/ }).click();
  await expect(bar.getByText('Выбрано: 2')).toBeVisible();

  state.failNextMarkSelected = true;
  await bar.getByRole('button', { name: 'Прочитать выбранные' }).click();
  await expect(page.getByText('Не удалось отметить выбранные')).toBeVisible();
  await expect(bar.getByText('Выбрано: 2')).toBeVisible();

  state.failNextMarkSelected = false;
  await bar.getByRole('button', { name: 'Прочитать выбранные' }).click();
  await expect(bar).toBeHidden();
  await expect(page.locator('main button[data-unread]')).toHaveCount(1);
  await expect(page.getByText('Второе событие')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Уведомления: 1', exact: true })).toBeVisible();

  await page.getByLabel('Статус', { exact: true }).selectOption('all');
  await page.getByRole('button', { name: 'Выбрать', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Выбрать все показанные' }).check({ force: true });
  await expect(bar.getByText('Выбрано: 3')).toBeVisible();

  await page.getByLabel('Поиск уведомлений').fill('Второе');
  await expect(bar).toBeHidden();
});

test('should wrap long titles and bodies without horizontal overflow during mobile selection mode', async ({
  page,
}) => {
  const items = [
    makeRawNotification(11, {
      title: 'ОченьДлинныйЗаголовокУведомленияДляПроверкиПереносаСтрокНаМобильномЭкране375px',
      body: 'Подробности_заказа_https://swiftdrop.example.com/orders/48213/tracking/very-long-segment-without-spaces',
      isRead: false,
    }),
    makeRawNotification(10, { title: 'Короткое событие', body: 'Текст', isRead: false }),
  ];

  await setupNotificationsStub(page, ROLE.CLIENT, items);
  await page.setViewportSize(MOBILE);
  await page.goto(ROLE_NOTIFICATIONS_ROUTES[ROLE.CLIENT]);

  await page.getByRole('button', { name: 'Выбрать', exact: true }).click();
  await page.getByRole('button', { name: /ОченьДлинныйЗаголовок/ }).click();
  await expect(page.getByText('Выбрано: 1')).toBeVisible();
  await expectNoOverflow(page, MOBILE.width);
});
