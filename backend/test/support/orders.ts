import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq, sql } from 'drizzle-orm';
import { ORDER_STATUS, type OrderStatus } from '@/common/enums/order-status.enum';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { ORDER_ID_ROUTE_PARAM, ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { COOKIE_HEADER, type registerUser, validRegistration } from './auth';
import { VALID_ORDER } from './fixtures';
import { getApi, postApi } from './http';
import { statusChange } from './order-status';

export type Cookies = Awaited<ReturnType<typeof registerUser>>['cookies'];

// Registration data of a second client, to check that clients do not see each other's orders.
export const SECOND_CLIENT = {
  ...validRegistration,
  email: 'anna@example.com',
  phone: '+375297654321',
};

export function postOrder(
  app: NestExpressApplication,
  cookies: Cookies,
  body: Record<string, unknown>,
) {
  return postApi(app, ORDERS_ROUTES.BASE).set(COOKIE_HEADER, cookies).send(body);
}

// Places orders one after another, so their creation order is the order of the returned ids.
export async function placeOrders(
  app: NestExpressApplication,
  cookies: Cookies,
  count: number,
): Promise<number[]> {
  const ids: number[] = [];

  for (let index = 0; index < count; index += 1) {
    const response = await postOrder(app, cookies, VALID_ORDER).expect(HttpStatus.CREATED);
    ids.push(response.body.orderId);
  }

  return ids;
}

export function getOrders(
  app: NestExpressApplication,
  cookies: Cookies,
  params: Record<string, string | number> = {},
) {
  return getApi(app, ORDERS_ROUTES.BASE).set(COOKIE_HEADER, cookies).query(params);
}

export function cancelOrder(
  app: NestExpressApplication,
  cookies: Cookies,
  orderId: number | string,
) {
  const path = `${ORDERS_ROUTES.BASE}/${ORDERS_ROUTES.CANCEL.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;

  return postApi(app, path).set(COOKIE_HEADER, cookies);
}

const PAID_FACT_STATUSES = new Set<OrderStatus>([
  ORDER_STATUS.AWAITING_CONFIRMATION,
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  ORDER_STATUS.COURIER_ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.DELIVERED,
]);

const CONFIRMED_FACT_STATUSES = new Set<OrderStatus>([
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
  ORDER_STATUS.COURIER_ASSIGNED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.DELIVERED,
]);

export async function setOrderStatus(
  db: Database,
  orderId: number,
  status: OrderStatus,
): Promise<void> {
  const now = new Date();

  await db
    .update(orders)
    .set({
      ...statusChange(status, now),
      ...(PAID_FACT_STATUSES.has(status)
        ? { paidAt: sql`coalesce(${orders.paidAt}, ${now})` }
        : {}),
      ...(CONFIRMED_FACT_STATUSES.has(status)
        ? { confirmedAt: sql`coalesce(${orders.confirmedAt}, ${now})` }
        : {}),
    })
    .where(eq(orders.orderId, orderId));
}

export async function readOrderStatus(db: Database, orderId: number): Promise<OrderStatus> {
  const [order] = await db
    .select({ status: orders.status })
    .from(orders)
    .where(eq(orders.orderId, orderId));

  return order.status;
}
