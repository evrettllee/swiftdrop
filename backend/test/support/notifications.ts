import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { desc, eq } from 'drizzle-orm';
import type { NotificationCategory } from '@/common/enums/notification-category.enum';
import type { Database } from '@/database/database.module';
import {
  notifications,
  orders,
  users,
  type NotificationNavigationPayload,
} from '@/database/schema';
import {
  COURIER_OFFERS_ROUTES,
  OFFER_ID_ROUTE_PARAM,
} from '@/modules/assignment/constants/assignment.constants';
import { COURIER_ORDERS_ROUTES } from '@/modules/deliveries/constants/deliveries.constants';
import {
  NOTIFICATION_ID_ROUTE_PARAM,
  NOTIFICATIONS_ROUTES,
} from '@/modules/notifications/constants/notifications.constants';
import { ORDER_ID_ROUTE_PARAM } from '@/modules/orders/constants/orders.constants';
import { COOKIE_HEADER } from './auth';
import { getApi, patchApi, postApi } from './http';

function withCookies<T extends { set: (header: string, value: string) => T }>(
  request: T,
  cookies?: string,
): T {
  return cookies ? request.set(COOKIE_HEADER, cookies) : request;
}

export function getNotifications(
  app: NestExpressApplication,
  cookies?: string,
  query: Record<string, string | number> = {},
) {
  return withCookies(getApi(app, NOTIFICATIONS_ROUTES.BASE).query(query), cookies);
}

export function getUnreadNotificationsCount(app: NestExpressApplication, cookies?: string) {
  return withCookies(
    getApi(app, `${NOTIFICATIONS_ROUTES.BASE}/${NOTIFICATIONS_ROUTES.UNREAD_COUNT}`),
    cookies,
  );
}

export function patchNotificationRead(
  app: NestExpressApplication,
  cookies: string | undefined,
  notificationId: number | string,
) {
  const path = `${NOTIFICATIONS_ROUTES.BASE}/${NOTIFICATIONS_ROUTES.MARK_READ.replace(NOTIFICATION_ID_ROUTE_PARAM, String(notificationId))}`;

  return withCookies(patchApi(app, path), cookies);
}

export function patchSelectedNotificationsRead(
  app: NestExpressApplication,
  cookies: string | undefined,
  body: Record<string, unknown>,
) {
  return withCookies(
    patchApi(app, `${NOTIFICATIONS_ROUTES.BASE}/${NOTIFICATIONS_ROUTES.MARK_SELECTED_READ}`).send(
      body,
    ),
    cookies,
  );
}

export function patchAllNotificationsRead(app: NestExpressApplication, cookies?: string) {
  return withCookies(
    patchApi(app, `${NOTIFICATIONS_ROUTES.BASE}/${NOTIFICATIONS_ROUTES.MARK_ALL_READ}`),
    cookies,
  );
}

export async function insertNotificationRow(
  db: Database,
  values: {
    userId: number;
    category: NotificationCategory;
    eventType: string;
    title: string;
    body: string;
    payload?: NotificationNavigationPayload;
    eventKey?: string | null;
    createdAt?: Date;
    readAt?: Date | null;
  },
): Promise<number> {
  const [inserted] = await db
    .insert(notifications)
    .values({
      userId: values.userId,
      category: values.category,
      eventType: values.eventType,
      title: values.title,
      body: values.body,
      payload: values.payload ?? {},
      eventKey: values.eventKey ?? null,
      ...(values.createdAt ? { createdAt: values.createdAt } : {}),
      ...(values.readAt !== undefined ? { readAt: values.readAt } : {}),
    })
    .returning({ notificationId: notifications.notificationId });

  return inserted.notificationId;
}

export function listDbUserNotifications(db: Database, userId: number) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt), desc(notifications.notificationId));
}

export async function findUserIdByEmail(db: Database, email: string): Promise<number> {
  const [row] = await db.select({ userId: users.userId }).from(users).where(eq(users.email, email));

  return row.userId;
}

export async function completeOfferDeliveryFlow(
  app: NestExpressApplication,
  db: Database,
  courierCookies: string,
  orderId: number,
  offerId: number,
  otpCode: string,
): Promise<void> {
  const orderPath = (route: string) =>
    `${COURIER_ORDERS_ROUTES.BASE}/${route.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;
  const acceptPath = `${COURIER_OFFERS_ROUTES.BASE}/${COURIER_OFFERS_ROUTES.ACCEPT.replace(OFFER_ID_ROUTE_PARAM, String(offerId))}`;

  await postApi(app, acceptPath).set(COOKIE_HEADER, courierCookies).expect(HttpStatus.OK);
  await postApi(app, orderPath(COURIER_ORDERS_ROUTES.PICKUP))
    .set(COOKIE_HEADER, courierCookies)
    .expect(HttpStatus.OK);
  await postApi(app, orderPath(COURIER_ORDERS_ROUTES.DEPART))
    .set(COOKIE_HEADER, courierCookies)
    .expect(HttpStatus.OK);
  await db.update(orders).set({ otpCode }).where(eq(orders.orderId, orderId));
  await postApi(app, orderPath(COURIER_ORDERS_ROUTES.DELIVER))
    .set(COOKIE_HEADER, courierCookies)
    .send({ code: otpCode })
    .expect(HttpStatus.OK);
}
