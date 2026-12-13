import { expect, test } from '@playwright/test';
import {
  COURIER_VEHICLE_TEXTS,
  VEHICLE_VALIDATION_MESSAGES,
} from '../../src/pages/courier-vehicle/config/texts';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { COURIERS_API_PATHS } from '../../src/shared/api/endpoints/courier';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  HTTP_STATUS,
} from '../../src/shared/api/request-config';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import {
  getCourierMe,
  requireCourier,
  restoreVehicle,
  setCourierAvailability,
  signInAsCourier,
  signInAsCourierByForm,
  signInCourierByApi,
  stubCourierWithoutVehicle,
} from '../support/courier/courier';
import { fillCar, saveVehicleButton, waitForPath } from '../support/courier/courier-pages';

// These tests change nothing on the backend; the ones that do are in courier-shift.spec.ts.
const WRONG_PLATE = '12*4';

test.beforeEach(() => {
  requireCourier();
});

test('should open the vehicle page when a courier without a vehicle signs in', async ({ page }) => {
  await stubCourierWithoutVehicle(page);

  await signInAsCourierByForm(page);

  await waitForPath(page, APP_ROUTES.COURIER_VEHICLE);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    COURIER_VEHICLE_TEXTS.PAGE_TITLE,
  );
  await expect(page.getByText(COURIER_VEHICLE_TEXTS.NO_VEHICLE)).toBeVisible();
});

test('should show the error under the plate and send nothing when the plate is wrong', async ({
  page,
}) => {
  let isSent = false;
  page.on('request', (request) => {
    if (request.method() === 'PUT') {
      isSent = true;
    }
  });

  await signInAsCourier(page);
  await waitForPath(page, APP_ROUTES.COURIER_WORK);
  await page.goto(APP_ROUTES.COURIER_VEHICLE);
  await fillCar(page, WRONG_PLATE);
  await saveVehicleButton(page).click();

  const plate = page.getByLabel(COURIER_VEHICLE_TEXTS.LICENSE_PLATE, { exact: true });
  await expect(plate).toHaveAttribute('aria-invalid', 'true');
  await expect(plate).toHaveAccessibleDescription(VEHICLE_VALIDATION_MESSAGES.PLATE_INVALID);
  await expect(plate).toBeFocused();
  expect(isSent).toBe(false);
});

test('should enforce real backend courier vehicle availability restriction on shift and recover safely', async ({
  page,
}) => {
  await signInCourierByApi(page.request);
  const original = await getCourierMe(page.request);
  test.skip(original.activeOrderId !== null, 'Seeded courier has an active order');

  try {
    if (original.isAvailable) {
      await setCourierAvailability(page.request, false);
    }

    await page.goto(APP_ROUTES.COURIER_PROFILE);
    const changeLink = page.getByRole('link', { name: PROFILE_TEXTS.COURIER_VEHICLE_CHANGE });
    await expect(changeLink).toBeVisible();
    await changeLink.click();

    await page.getByRole('button', { name: COURIER_VEHICLE_TEXTS.CANCEL }).click();
    await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.COURIER_PROFILE}$`));

    await page.getByRole('link', { name: PROFILE_TEXTS.COURIER_VEHICLE_CHANGE }).click();
    await fillCar(page, '7777 KA-7');

    const saveBtn = saveVehicleButton(page);
    const cancelBtn = page.getByRole('button', { name: COURIER_VEHICLE_TEXTS.CANCEL });
    const vehicleForm = saveBtn.locator('xpath=ancestor::form[1]');
    await page.setViewportSize({ width: 1440, height: 900 });
    const [desktopSaveBox, desktopCancelBox, desktopFormBox] = await Promise.all([
      saveBtn.boundingBox(),
      cancelBtn.boundingBox(),
      vehicleForm.boundingBox(),
    ]);
    expect(
      Math.abs(
        (desktopFormBox?.x ?? 0) +
          (desktopFormBox?.width ?? 0) -
          ((desktopSaveBox?.x ?? 0) + (desktopSaveBox?.width ?? 0)),
      ),
    ).toBeLessThanOrEqual(2);
    expect((desktopCancelBox?.x ?? 0) + (desktopCancelBox?.width ?? 0)).toBeLessThanOrEqual(
      desktopSaveBox?.x ?? 0,
    );

    await page.setViewportSize({ width: 375, height: 844 });
    const [mobileSaveBox, mobileCancelBox, mobileFormBox] = await Promise.all([
      saveBtn.boundingBox(),
      cancelBtn.boundingBox(),
      vehicleForm.boundingBox(),
    ]);
    expect(Math.abs((mobileFormBox?.width ?? 0) - (mobileSaveBox?.width ?? 0))).toBeLessThanOrEqual(
      2,
    );
    expect(
      Math.abs((mobileFormBox?.width ?? 0) - (mobileCancelBox?.width ?? 0)),
    ).toBeLessThanOrEqual(2);
    expect((mobileSaveBox?.y ?? 0) + (mobileSaveBox?.height ?? 0)).toBeLessThanOrEqual(
      mobileCancelBox?.y ?? 0,
    );

    await page.setViewportSize({ width: 1280, height: 720 });
    await saveBtn.click();
    await expect(page).toHaveURL(new RegExp(`${APP_ROUTES.COURIER_PROFILE}$`));
    await expect(page.getByText(/7777 KA-7/)).toBeVisible();

    await setCourierAvailability(page.request, true);
    await page.reload();
    await expect(
      page.getByRole('button', { name: PROFILE_TEXTS.COURIER_VEHICLE_CHANGE }),
    ).toBeDisabled();
    await expect(page.getByText('Чтобы изменить транспорт, завершите смену.')).toBeVisible();

    await page.goto(APP_ROUTES.COURIER_VEHICLE);
    await expect(page.getByText(COURIER_VEHICLE_TEXTS.EDIT_LOCKED_TITLE)).toBeVisible();
    await expect(page.getByText('Чтобы изменить транспорт, завершите смену.')).toBeVisible();

    const conflictResponse = await page.request.put(
      `${API_BASE_PATH}${COURIERS_API_PATHS.VEHICLE}`,
      {
        headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
        data: { type: 'bicycle' },
      },
    );
    expect(conflictResponse.status()).toBe(HTTP_STATUS.CONFLICT);
  } finally {
    await setCourierAvailability(page.request, false);
    await restoreVehicle(page.request, original.vehicle);
    if (original.isAvailable) {
      await setCourierAvailability(page.request, true);
    }
  }
});
