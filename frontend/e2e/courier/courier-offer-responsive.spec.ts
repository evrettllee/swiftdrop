import { expect, test } from '@playwright/test';
import { OFFER_TEXTS } from '../../src/features/order-offer/config/texts';
import { VEHICLE_TYPE } from '../../src/shared/api/endpoints/courier';
import { APP_ROUTES } from '../../src/shared/routes/app-routes';
import { ROLE } from '../../src/shared/session/auth-user';
import { stubOrderLive } from '../support/app-socket';
import { stubCourierOnOrder } from '../support/courier/courier-order';
import { stubMapbox } from '../support/mapbox';
import { buildTestOffer, stubCurrentOffer } from '../support/offers';
import { stubSession } from '../support/stub-session';

const OFFER_ID = 990002;
const VIEWPORT = { width: 320, height: 720 };

test('should keep both offer buttons visible when long addresses wrap on 320px screen', async ({
  page,
}) => {
  await page.setViewportSize(VIEWPORT);
  await stubSession(page, ROLE.COURIER);
  await stubOrderLive(page);
  await stubCourierOnOrder(page, {
    order: null,
    profile: {
      isAvailable: true,
      vehicle: { type: VEHICLE_TYPE.BICYCLE, brand: null, model: null, licensePlate: null },
      activeOrderId: null,
      ratingAverage: null,
      ratingCount: 0,
    },
  });
  await stubMapbox(page);
  const baseOffer = buildTestOffer(OFFER_ID);
  await stubCurrentOffer(page, {
    ...baseOffer,
    pickup: {
      ...baseOffer.pickup,
      city: 'Республика Беларусь, Минск',
      street: 'проспект Независимости, дом 185, корпус 2, административный блок, подъезд 4, этаж 7',
      apartment: 'офис 705',
    },
    delivery: {
      ...baseOffer.delivery,
      city: 'Республика Беларусь, Минск',
      street: 'улица Петра Мстиславца, дом 24, корпус 1, бизнес-центр, ресепшен на первом этаже',
    },
  });

  await page.goto(APP_ROUTES.COURIER_WORK);
  const dialog = page.getByRole('dialog', { name: OFFER_TEXTS.TITLE });
  const heading = dialog.getByRole('heading', { name: OFFER_TEXTS.TITLE });
  const accept = dialog.getByRole('button', { name: OFFER_TEXTS.ACCEPT });
  const decline = dialog.getByRole('button', { name: OFFER_TEXTS.DECLINE });

  await expect(dialog).toBeVisible();
  await expect(heading).toBeVisible();
  await expect(accept).toBeVisible();
  await expect(decline).toBeVisible();

  const headingBox = await heading.boundingBox();
  const acceptBox = await accept.boundingBox();
  const declineBox = await decline.boundingBox();
  expect(headingBox?.y ?? -1).toBeGreaterThanOrEqual(0);
  expect((acceptBox?.y ?? 0) + (acceptBox?.height ?? 0)).toBeLessThanOrEqual(VIEWPORT.height);
  expect((declineBox?.y ?? 0) + (declineBox?.height ?? 0)).toBeLessThanOrEqual(VIEWPORT.height);
});
