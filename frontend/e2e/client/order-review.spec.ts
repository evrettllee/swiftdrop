import { expect, test } from '@playwright/test';
import { LINE_TEXTS } from '../../src/pages/courier-work/config/texts';
import { ORDER_REVIEW_TEXTS } from '../../src/pages/order/config/review';
import { ORDER_COURIER_TEXTS } from '../../src/pages/order/config/tracking';
import { PROFILE_TEXTS } from '../../src/pages/profile/config/texts';
import { COURIERS_API_PATHS, courierMeSchema } from '../../src/shared/api/endpoints/courier';
import { REVIEWS_API_PATHS } from '../../src/shared/api/endpoints/review';
import {
  API_BASE_PATH,
  CSRF_HEADER_NAME,
  CSRF_HEADER_VALUE,
  HTTP_STATUS,
} from '../../src/shared/api/request-config';
import { APP_ROUTES, getOrderPath } from '../../src/shared/routes/app-routes';
import { placeOrderWithSession, TEST_ORDER } from '../support/client/checkout';
import { registerClient } from '../support/client/client';
import { signInAsCourier } from '../support/courier/courier';
import {
  PICKUP_POSITION,
  prepareCourier,
  readDeliveryCode,
  releaseCourier,
  requireDeliveryFlow,
} from '../support/courier/delivery-flow';
import { acceptOffer, deliverWithCode, pickUpAndDepart, press } from '../support/courier/delivery-steps';
import { stubMapbox } from '../support/mapbox';
import { payOrder } from '../support/stripe-webhook';

const REAL_FLOW_TIMEOUT_MS = 120_000;
const POLL_TIMEOUT_MS = 15_000;

test.describe('real backend order review lifecycle', () => {
  test.describe.configure({ mode: 'serial' });

  test('should submit review after delivery, prevent duplicates, update courier rating, and enforce auth', async ({
    browser,
    request,
  }) => {
    requireDeliveryFlow();
    test.setTimeout(REAL_FLOW_TIMEOUT_MS);

    const courierContext = await browser.newContext({
      geolocation: PICKUP_POSITION,
      permissions: ['geolocation'],
    });
    const courierPage = await courierContext.newPage();
    await stubMapbox(courierPage);
    await signInAsCourier(courierPage);
    const vehicleToRestore = await prepareCourier(courierPage.request);
    const beforeMe = courierMeSchema.parse(
      await (await courierPage.request.get(`${API_BASE_PATH}${COURIERS_API_PATHS.ME}`)).json(),
    );

    const clientContext = await browser.newContext();
    const clientPage = await clientContext.newPage();
    await stubMapbox(clientPage);
    await registerClient(clientPage.request);

    try {
      await courierPage.goto(APP_ROUTES.COURIER_WORK);
      await press(courierPage, LINE_TEXTS.GO_ONLINE);
      await clientPage.goto(APP_ROUTES.ORDER_NEW);
      const placed = await placeOrderWithSession(clientPage, TEST_ORDER);
      const orderId = placed.orderId;
      await payOrder(clientPage.request, orderId, placed.sessionId);

      await clientPage.goto(getOrderPath(orderId));
      await acceptOffer(courierPage);
      await pickUpAndDepart(courierPage);
      const codeSection = clientPage.getByRole('heading', {
        name: ORDER_COURIER_TEXTS.CODE_SECTION,
        exact: true,
      });
      await expect(codeSection).toBeVisible({ timeout: POLL_TIMEOUT_MS });
      await deliverWithCode(courierPage, await readDeliveryCode(clientPage));

      await expect(
        clientPage.getByRole('heading', { name: ORDER_REVIEW_TEXTS.FORM_TITLE }),
      ).toBeVisible({ timeout: POLL_TIMEOUT_MS });

      const commentText = 'Очень пунктуальный курьер';
      await clientPage.getByRole('radio', { name: ORDER_REVIEW_TEXTS.ratingOption(5) }).click();
      await clientPage.getByLabel(ORDER_REVIEW_TEXTS.COMMENT_LABEL).fill(`  ${commentText}  `);
      await clientPage.getByRole('button', { name: ORDER_REVIEW_TEXTS.SUBMIT }).click();

      const reviewCard = clientPage.locator('section', {
        hasText: ORDER_REVIEW_TEXTS.READONLY_TITLE,
      });
      await expect(reviewCard).toBeVisible();
      await expect(reviewCard).toContainText(ORDER_REVIEW_TEXTS.ratingValue(5));
      await expect(reviewCard).toContainText(commentText);
      await expect(reviewCard.getByRole('button')).toHaveCount(0);

      await clientPage.reload();
      await expect(
        clientPage.getByRole('heading', { name: ORDER_REVIEW_TEXTS.READONLY_TITLE }),
      ).toBeVisible();
      await expect(
        clientPage.getByRole('heading', { name: ORDER_REVIEW_TEXTS.FORM_TITLE }),
      ).toHaveCount(0);

      const expectedCount = beforeMe.ratingCount + 1;
      await expect(clientPage.getByText(`(${expectedCount} `)).toBeVisible({
        timeout: POLL_TIMEOUT_MS,
      });

      const duplicate = await clientPage.request.post(
        `${API_BASE_PATH}${REVIEWS_API_PATHS.orderReview(orderId)}`,
        {
          headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
          data: { rating: 4, comment: 'Повторный отзыв' },
        },
      );
      expect(duplicate.status()).toBe(HTTP_STATUS.CONFLICT);

      const guestAttempt = await request.post(
        `${API_BASE_PATH}${REVIEWS_API_PATHS.orderReview(orderId)}`,
        {
          headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
          data: { rating: 4, comment: null },
        },
      );
      expect(guestAttempt.status()).toBe(HTTP_STATUS.UNAUTHORIZED);

      const courierAttempt = await courierPage.request.post(
        `${API_BASE_PATH}${REVIEWS_API_PATHS.orderReview(orderId)}`,
        {
          headers: { [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE },
          data: { rating: 4, comment: null },
        },
      );
      expect(courierAttempt.status()).toBe(HTTP_STATUS.FORBIDDEN);

      await courierPage.goto(APP_ROUTES.COURIER_PROFILE);
      await expect(courierPage.getByText(PROFILE_TEXTS.COURIER_SECTION_TITLE)).toBeVisible();
      await courierPage.getByRole('link', { name: PROFILE_TEXTS.COURIER_REVIEWS_ACTION }).click();
      await expect(courierPage).toHaveURL(APP_ROUTES.COURIER_REVIEWS);
      await expect(courierPage.getByText(`Заказ №${orderId}`)).toBeVisible();
      await expect(courierPage.getByText(commentText)).toBeVisible();
    } finally {
      await releaseCourier(courierPage.request, vehicleToRestore);
      await courierContext.close();
      await clientContext.close();
    }
  });
});
