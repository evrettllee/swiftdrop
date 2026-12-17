import { expect, test } from '@playwright/test';
import { TARIFF_DETAILS_TEXTS } from '../../src/entities/zone/config/texts';
import { MANAGER_ZONES_API_PATHS } from '../../src/shared/staff-api/manager-zones';
import { stubZones, updateZone, ZONES_PATH } from '../support/manager/manager-zones';

test('should show active tariff rates when editing and update immediately on change', async ({
  page,
}) => {
  await stubZones(page);
  let tariffRequests = 0;
  page.on('request', (request) => {
    if (request.url().includes(MANAGER_ZONES_API_PATHS.TARIFFS)) {
      tariffRequests += 1;
    }
  });

  await page.goto(`${ZONES_PATH}/4`);
  const dialog = page.getByRole('dialog', { name: 'Изменить зону «Минск, центр»' });
  await expect(dialog.getByRole('combobox', { name: 'Тариф' })).toHaveValue('1');
  await expect(dialog.getByText('1,50 BYN')).toBeVisible();
  await expect(dialog.getByText('0,75 BYN')).toBeVisible();
  await expect(dialog.getByText('8,00 BYN')).toBeVisible();
  await expect(dialog.getByText('3,00 BYN')).toBeVisible();
  await expect(dialog.getByText(TARIFF_DETAILS_TEXTS.NOTE)).toBeVisible();
  const requestsBeforeSwitch = tariffRequests;

  await dialog.getByRole('combobox', { name: 'Тариф' }).selectOption('3');
  await expect(dialog.getByText('1,25 BYN')).toBeVisible();
  await expect(dialog.getByText('0,60 BYN')).toBeVisible();
  await expect(dialog.getByText('6,50 BYN')).toBeVisible();
  await expect(dialog.getByText('2,50 BYN')).toBeVisible();
  await expect(dialog.getByText('1,50 BYN')).toBeHidden();
  expect(tariffRequests).toBe(requestsBeforeSwitch);
});

test('should preserve missing inactive tariff selection without fabricated zero rates', async ({
  page,
}) => {
  const stub = await stubZones(page);
  updateZone(stub, 2, {
    tariff: { id: 99, name: 'Архивный тариф' },
  });

  await page.goto(`${ZONES_PATH}/2`);
  const dialog = page.getByRole('dialog', { name: 'Изменить зону «Заславль»' });
  const select = dialog.getByRole('combobox', { name: 'Тариф' });
  await expect(select).toHaveValue('99');
  await expect(dialog.getByText(TARIFF_DETAILS_TEXTS.UNAVAILABLE)).toBeVisible();
  await expect(dialog.getByText(TARIFF_DETAILS_TEXTS.NOTE)).toBeVisible();
  await expect(dialog.getByText('0,00 BYN')).toBeHidden();

  await select.selectOption('2');
  await expect(dialog.getByText(TARIFF_DETAILS_TEXTS.UNAVAILABLE)).toBeHidden();
  await expect(dialog.getByText('1,00 BYN')).toBeVisible();
  await expect(dialog.getByText('0,50 BYN')).toBeVisible();
  await expect(dialog.getByText('5,00 BYN')).toBeVisible();
  await expect(dialog.getByText('2,00 BYN')).toBeVisible();
});
