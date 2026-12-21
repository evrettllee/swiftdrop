import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { COURIER_ORDERS_ROUTES } from '@/modules/deliveries/constants/deliveries.constants';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { placeConfirmedOrder } from '@test/support/chat';
import { assignOrder } from '@test/support/couriers';
import { getApi } from '@test/support/http';
import { SECOND_CLIENT, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import {
  createCourierWithProfile,
  createMemoryStorageGateway,
  createTransparentPng,
  deleteOwnAvatar,
  findUserAvatarRow,
  uploadOwnAvatar,
} from '@test/support/profile-avatars';

function getByUrl(app: NestExpressApplication, apiUrl: string, cookies: string | null) {
  const req = getApi(app, apiUrl.replace(/^\/api\//, ''));
  return cookies === null ? req : req.set(COOKIE_HEADER, cookies);
}

function assertPrivateWebp(headers: Record<string, unknown>) {
  expect(headers['cache-control']).toBe('private, no-store');
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['vary']).toBe('Cookie');
  expect(String(headers['content-type'])).toContain(STORAGE_MIME_TYPE.WEBP);
}

describe('Contextual order avatar access (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();
  const memoryStorage = createMemoryStorageGateway();

  beforeAll(async () => {
    app = await createTestApp([
      { token: OsrmService, useValue: { getRoute } },
      { token: StorageGateway, useValue: memoryStorage.gateway },
    ]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    memoryStorage.reset();
    await resetServiceArea(db, getRoute);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should authorize client courier avatar across lifecycle, reassignment, replacement and removal', async () => {
    const client = await registerUser(app);
    const otherClient = await registerUser(app, SECOND_CLIENT);
    const courierOne = await createCourierWithProfile(app, db, '10');
    const courierTwo = await createCourierWithProfile(app, db, '11');
    const orderId = await placeConfirmedOrder(app, db, client.cookies);

    await getApi(app, `orders/${orderId}/courier/avatar`)
      .set(COOKIE_HEADER, client.cookies)
      .expect(HttpStatus.NOT_FOUND);
    await uploadOwnAvatar(app, courierOne.cookies, await createTransparentPng(16, 16)).expect(
      HttpStatus.OK,
    );
    const firstVersion = (await findUserAvatarRow(db, courierOne.userId))!.updatedAt.getTime();
    await assignOrder(db, orderId, courierOne.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);

    const view = await getApi(app, `orders/${orderId}/courier`)
      .set(COOKIE_HEADER, client.cookies)
      .expect(HttpStatus.OK);
    const avatarUrl = view.body.courier.avatarUrl as string;
    expect(avatarUrl).toBe(`/api/orders/${orderId}/courier/avatar?v=${firstVersion}`);
    assertPrivateWebp(
      (await getByUrl(app, avatarUrl, client.cookies).expect(HttpStatus.OK)).headers,
    );
    await getByUrl(app, avatarUrl, null).expect(HttpStatus.UNAUTHORIZED);
    await getByUrl(app, avatarUrl, courierOne.cookies).expect(HttpStatus.FORBIDDEN);
    await getByUrl(app, avatarUrl, otherClient.cookies).expect(HttpStatus.NOT_FOUND);

    await uploadOwnAvatar(app, courierOne.cookies, await createTransparentPng(24, 24)).expect(
      HttpStatus.OK,
    );
    const secondVersion = (await findUserAvatarRow(db, courierOne.userId))!.updatedAt.getTime();
    expect(secondVersion).toBeGreaterThanOrEqual(firstVersion);

    await assignOrder(db, orderId, courierTwo.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);
    const afterReassign = await getApi(app, `orders/${orderId}/courier`)
      .set(COOKIE_HEADER, client.cookies)
      .expect(HttpStatus.OK);
    expect(afterReassign.body.courier.avatarUrl).toBeNull();
    await getByUrl(app, avatarUrl, client.cookies).expect(HttpStatus.NOT_FOUND);

    await uploadOwnAvatar(app, courierTwo.cookies, await createTransparentPng(20, 20)).expect(
      HttpStatus.OK,
    );
    await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);
    const delivered = await getApi(app, `orders/${orderId}/courier`)
      .set(COOKIE_HEADER, client.cookies)
      .expect(HttpStatus.OK);
    await getByUrl(app, delivered.body.courier.avatarUrl, client.cookies).expect(HttpStatus.OK);
    await deleteOwnAvatar(app, courierTwo.cookies).expect(HttpStatus.OK);
    await getByUrl(app, delivered.body.courier.avatarUrl, client.cookies).expect(
      HttpStatus.NOT_FOUND,
    );
    await setOrderStatus(db, orderId, ORDER_STATUS.CANCELLED);
    await getApi(app, `orders/${orderId}/courier/avatar`)
      .set(COOKIE_HEADER, client.cookies)
      .expect(HttpStatus.NOT_FOUND);
  });

  it('should authorize courier sender avatar only for the active assigned order', async () => {
    const client = await registerUser(app);
    const courierOne = await createCourierWithProfile(app, db, '20');
    const courierTwo = await createCourierWithProfile(app, db, '21');
    const orderId = await placeConfirmedOrder(app, db, client.cookies);
    await uploadOwnAvatar(app, client.cookies, await createTransparentPng(16, 16)).expect(
      HttpStatus.OK,
    );
    await getApi(app, `${COURIER_ORDERS_ROUTES.BASE}/${orderId}/sender/avatar`)
      .set(COOKIE_HEADER, courierOne.cookies)
      .expect(HttpStatus.NOT_FOUND);
    await assignOrder(db, orderId, courierOne.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);
    const current = await getApi(
      app,
      `${COURIER_ORDERS_ROUTES.BASE}/${COURIER_ORDERS_ROUTES.CURRENT}`,
    )
      .set(COOKIE_HEADER, courierOne.cookies)
      .expect(HttpStatus.OK);
    const senderUrl = current.body.order.sender.avatarUrl as string;
    expect(senderUrl).toContain(`/api/couriers/me/orders/${orderId}/sender/avatar?v=`);
    assertPrivateWebp(
      (await getByUrl(app, senderUrl, courierOne.cookies).expect(HttpStatus.OK)).headers,
    );
    await getByUrl(app, senderUrl, null).expect(HttpStatus.UNAUTHORIZED);
    await getByUrl(app, senderUrl, client.cookies).expect(HttpStatus.FORBIDDEN);
    await getByUrl(app, senderUrl, courierTwo.cookies).expect(HttpStatus.NOT_FOUND);

    await assignOrder(db, orderId, courierTwo.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);
    await getByUrl(app, senderUrl, courierOne.cookies).expect(HttpStatus.NOT_FOUND);
    await getByUrl(app, senderUrl, courierTwo.cookies).expect(HttpStatus.OK);
    await setOrderStatus(db, orderId, ORDER_STATUS.DELIVERED);
    await getByUrl(app, senderUrl, courierTwo.cookies).expect(HttpStatus.NOT_FOUND);
  });
});
