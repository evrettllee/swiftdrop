import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import {
  CLIENT_ORDER_COURIER_ROUTES,
  COURIER_ORDERS_ROUTES,
  COURIER_STATS_ROUTES,
} from '@/modules/deliveries/constants/deliveries.constants';
import { ORDER_ID_ROUTE_PARAM, ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import {
  CLIENT_ORDER_REVIEW_ROUTES,
  COURIER_REVIEWS_ROUTES,
} from '@/modules/reviews/constants/reviews.constants';
import { COOKIE_HEADER } from './auth';
import { assignOrder } from './couriers';
import { deleteApi, getApi, patchApi, postApi } from './http';
import type { Cookies } from './orders';

const TEST_DELIVERY_OTP = '4821';

export function submitReview(
  app: NestExpressApplication,
  cookies: Cookies | null,
  orderId: number | string,
  body: Record<string, unknown>,
) {
  const path = `${CLIENT_ORDER_REVIEW_ROUTES.BASE}/${CLIENT_ORDER_REVIEW_ROUTES.CREATE.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;
  const req = postApi(app, path).send(body);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function updateReview(
  app: NestExpressApplication,
  cookies: Cookies | null,
  orderId: number | string,
  body: Record<string, unknown>,
) {
  const path = `${CLIENT_ORDER_REVIEW_ROUTES.BASE}/${CLIENT_ORDER_REVIEW_ROUTES.BY_ORDER.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;
  const req = patchApi(app, path).send(body);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function deleteReview(
  app: NestExpressApplication,
  cookies: Cookies | null,
  orderId: number | string,
) {
  const path = `${CLIENT_ORDER_REVIEW_ROUTES.BASE}/${CLIENT_ORDER_REVIEW_ROUTES.BY_ORDER.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;
  const req = deleteApi(app, path);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function getCourierReviews(
  app: NestExpressApplication,
  cookies: Cookies | null,
  query: Record<string, string | number> = {},
) {
  const req = getApi(app, COURIER_REVIEWS_ROUTES.BASE).query(query);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function getClientOrder(app: NestExpressApplication, cookies: Cookies, orderId: number) {
  const path = `${ORDERS_ROUTES.BASE}/${ORDERS_ROUTES.BY_ID.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;

  return getApi(app, path).set(COOKIE_HEADER, cookies);
}

export function getClientOrderCourier(
  app: NestExpressApplication,
  cookies: Cookies,
  orderId: number,
) {
  const path = `${CLIENT_ORDER_COURIER_ROUTES.BASE}/${CLIENT_ORDER_COURIER_ROUTES.COURIER.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;

  return getApi(app, path).set(COOKIE_HEADER, cookies);
}

export function getCourierTodayStats(app: NestExpressApplication, cookies: string) {
  return getApi(app, `${COURIER_STATS_ROUTES.BASE}/${COURIER_STATS_ROUTES.TODAY}`).set(
    COOKIE_HEADER,
    cookies,
  );
}

export async function deliverOrderAsCourier(
  app: NestExpressApplication,
  db: Database,
  courierProfileId: number,
  courierCookies: string,
  orderId: number,
): Promise<void> {
  await assignOrder(db, orderId, courierProfileId, ORDER_STATUS.IN_TRANSIT);
  await db.update(orders).set({ otpCode: TEST_DELIVERY_OTP }).where(eq(orders.orderId, orderId));
  const path = `${COURIER_ORDERS_ROUTES.BASE}/${COURIER_ORDERS_ROUTES.DELIVER.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;
  await postApi(app, path).set(COOKIE_HEADER, courierCookies).send({ code: TEST_DELIVERY_OTP });
}
