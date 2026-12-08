import { expect, test } from '@playwright/test';
import { COURIER_VEHICLE_TEXTS } from '../../src/pages/courier-vehicle/config/texts';
import { PROFILE_API_PATHS } from '../../src/pages/profile/api/profile-api';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { COURIERS_API_PATHS } from '../../src/shared/api/endpoints/courier';
import { ORDER_STATUS } from '../../src/shared/api/endpoints/order';
import { API_BASE_PATH, HTTP_STATUS } from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { openRoleCabinet } from '../support/collapsible-sidebar';
import {
  buildOrderStubState,
  buildTestOrder,
  stubCourierOnOrder,
} from '../support/courier/courier-order';
import { buildStubProfile } from '../support/stub-session';

function buildCourierState(overrides: Record<string, unknown> = {}) {
  return {
    courierProfileId: 11,
    isAvailable: false,
    activeOrderId: null,
    ratingAverage: null,
    ratingCount: 0,
    vehicle: {
      type: 'car',
      brand: 'Skoda',
      model: 'Octavia',
      licensePlate: '1234 AB-7',
      maxWeightKg: 100,
      allowsFragile: true,
    },
    ...overrides,
  };
}

test('should disable vehicle change on courier profile with visible explanation and block direct route on shift or active order', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.COURIER);
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(ROLE.COURIER) }),
  );
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.ME}`, (route) =>
    route.fulfill({ json: buildCourierState({ isAvailable: true }) }),
  );

  await page.goto(APP_ROUTES.COURIER_PROFILE);
  const changeButton = page.getByRole('button', { name: PROFILE_TEXTS.COURIER_VEHICLE_CHANGE });
  await expect(changeButton).toBeDisabled();
  await expect(page.getByText('Чтобы изменить транспорт, завершите смену.')).toBeVisible();

  await page.goto(APP_ROUTES.COURIER_VEHICLE);
  await expect(page.getByText(COURIER_VEHICLE_TEXTS.EDIT_LOCKED_TITLE)).toBeVisible();
  await expect(page.getByText('Чтобы изменить транспорт, завершите смену.')).toBeVisible();
  await expect(page.getByRole('button', { name: COURIER_VEHICLE_TEXTS.SUBMIT })).toHaveCount(0);

  await page.getByRole('link', { name: COURIER_VEHICLE_TEXTS.BACK_TO_PROFILE }).click();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.COURIER_PROFILE}$`));
});

test('should block vehicle edit during active order and recover cleanly on 409 conflict without losing cancel exit', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.COURIER);
  await stubOrderLive(page);
  await stubCourierOnOrder(
    page,
    buildOrderStubState(buildTestOrder(990007, ORDER_STATUS.COURIER_ASSIGNED), true),
  );
  await page.route(`**${API_BASE_PATH}${PROFILE_API_PATHS.ROOT}`, (route) =>
    route.fulfill({ json: buildStubProfile(ROLE.COURIER) }),
  );

  await page.goto(APP_ROUTES.COURIER_PROFILE);
  await expect(page.getByRole('button', { name: PROFILE_TEXTS.COURIER_VEHICLE_CHANGE })).toBeDisabled();
  await expect(page.getByText('Во время выполнения заказа транспорт менять нельзя.')).toBeVisible();

  await page.unroute(`**${API_BASE_PATH}${COURIERS_API_PATHS.ME}`);
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.ME}`, (route) =>
    route.fulfill({ json: buildCourierState({ activeOrderId: null, isAvailable: false }) }),
  );
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.VEHICLE}`, (route) =>
    route.fulfill({
      status: HTTP_STATUS.CONFLICT,
      json: { message: 'Профиль сейчас обновляется. Попробуйте ещё раз' },
    }),
  );

  await page.goto(APP_ROUTES.COURIER_VEHICLE);
  await page.getByRole('button', { name: COURIER_VEHICLE_TEXTS.SUBMIT }).click();
  await expect(page.getByText('Профиль сейчас обновляется. Попробуйте ещё раз')).toBeVisible();

  const cancelButton = page.getByRole('button', { name: COURIER_VEHICLE_TEXTS.CANCEL });
  await expect(cancelButton).toBeEnabled();
  await cancelButton.click();
  await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.COURIER_PROFILE}$`));
  await expect(page.getByText('Автомобиль')).toBeVisible();
});

test('should keep mandatory onboarding accessible without a looping cancel button when vehicle is missing', async ({
  page,
}) => {
  await openRoleCabinet(page, ROLE.COURIER);
  await page.route(`**${API_BASE_PATH}${COURIERS_API_PATHS.ME}`, (route) =>
    route.fulfill({ json: buildCourierState({ vehicle: null }) }),
  );

  await page.goto(APP_ROUTES.COURIER_VEHICLE);
  await expect(page.getByText(COURIER_VEHICLE_TEXTS.NO_VEHICLE)).toBeVisible();
  await expect(page.getByRole('button', { name: COURIER_VEHICLE_TEXTS.SUBMIT })).toBeVisible();
  await expect(page.getByRole('button', { name: COURIER_VEHICLE_TEXTS.CANCEL })).toHaveCount(0);
});
