import { expect, test } from '@playwright/test';
import { ADMIN_TARIFFS_TEXTS as TEXTS } from '../../src/pages/admin/tariffs/config/texts';
import { openAsAdmin } from '../support/admin/admin';
import { PHONE_VIEWPORT } from '../support/admin/admin-users';
import { TARIFFS_API, TARIFFS_PATH, tariffRow, tariffsTable } from '../support/admin/admin-tariffs';
import { expectNoOverflow } from '../support/set-password';

const MOCK_TARIFFS = [
  {
    tariffId: 1,
    name: 'Только выключенные',
    pricePerKm: 1.5,
    pricePerKg: 0.6,
    minPrice: 6,
    fragileFee: 2.5,
    isActive: true,
    zones: [
      { zoneId: 10, name: 'Минск', isActive: false },
      { zoneId: 11, name: 'Центр', isActive: false },
    ],
    updatedAt: '2026-10-20T09:00:00.000Z',
    updatedBy: null,
  },
  {
    tariffId: 2,
    name: 'Смешанный',
    pricePerKm: 1,
    pricePerKg: 0.5,
    minPrice: 5,
    fragileFee: 2,
    isActive: true,
    zones: [
      { zoneId: 12, name: 'Северный район обслуживания', isActive: true },
      { zoneId: 13, name: 'Южный пригород', isActive: false },
    ],
    updatedAt: '2026-10-19T09:00:00.000Z',
    updatedBy: null,
  },
];

test('should show inactive and mixed zone names for tariffs on desktop and mobile', async ({
  page,
}) => {
  await openAsAdmin(page);
  await page.route(`**${TARIFFS_API}*`, (route) => route.fulfill({ json: MOCK_TARIFFS }));
  await page.goto(TARIFFS_PATH);

  await expect(page.getByText(TEXTS.SUBTITLE)).toBeVisible();
  await expect(tariffRow(page, 'Только выключенные').getByRole('cell').nth(5)).toHaveText(
    'Минск (выкл.), Центр (выкл.)',
  );
  await expect(tariffRow(page, 'Смешанный').getByRole('cell').nth(5)).toHaveText(
    'Северный район обслуживания, Южный пригород (выкл.)',
  );
  await expect(tariffsTable(page)).not.toContainText('Нет активных зон');
  await expectNoOverflow(page);

  await page.setViewportSize(PHONE_VIEWPORT);
  const firstCard = page.getByRole('article').filter({ hasText: 'Только выключенные' });
  await expect(firstCard).toContainText('Зоны: Минск (выкл.), Центр (выкл.)');
  await expectNoOverflow(page);
});
