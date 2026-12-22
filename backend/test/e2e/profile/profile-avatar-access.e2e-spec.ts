import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { TICKET_TOPIC } from '@/common/enums/support-ticket.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { CLIENT_ORDER_COURIER_ROUTES } from '@/modules/deliveries/constants/deliveries.constants';
import { ORDER_ID_ROUTE_PARAM, ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import { createAdmin, getAdminUser } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { assignCourier, getChatHistory, placeConfirmedOrder } from '@test/support/chat';
import { getApi } from '@test/support/http';
import { getOrders } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import {
  createCourierWithProfile,
  createMemoryStorageGateway,
  createTransparentPng,
  findUserAvatarRow,
  getAdminUserAvatar,
  getManagerCourierAvatar,
  uploadOwnAvatar,
} from '@test/support/profile-avatars';
import { getTicket, getTickets, postTicket } from '@test/support/support-tickets';

describe('Profile avatars role access and client isolation (e2e)', () => {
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

  it('should enforce admin and manager scoping and exclude courier avatars from client APIs', async () => {
    const admin = await createAdmin(app, db);
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '2');
    const courier = await createCourierWithProfile(app, db, '3');
    const client = await registerUser(app);
    const clientCookies = client.cookies;
    await uploadOwnAvatar(app, courier.cookies, await createTransparentPng(16, 16)).expect(
      HttpStatus.OK,
    );

    await getAdminUserAvatar(app, clientCookies, courier.userId).expect(HttpStatus.FORBIDDEN);
    await getManagerCourierAvatar(app, clientCookies, courier.courierProfileId).expect(
      HttpStatus.FORBIDDEN,
    );
    await getAdminUserAvatar(app, manager.cookies, courier.userId).expect(HttpStatus.FORBIDDEN);
    await getManagerCourierAvatar(app, manager.cookies, manager.userId).expect(
      HttpStatus.NOT_FOUND,
    );

    const adminCard = await getAdminUser(app, admin, courier.userId).expect(HttpStatus.OK);
    expect(adminCard.body.avatarUrl).toBe(
      `/api/admin/users/${courier.userId}/avatar?v=${(await findUserAvatarRow(db, courier.userId))!.updatedAt.getTime()}`,
    );
    await getAdminUserAvatar(app, admin, courier.userId).expect(HttpStatus.OK);

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, courier.userId));
    await getManagerCourierAvatar(app, manager.cookies, courier.courierProfileId).expect(
      HttpStatus.NOT_FOUND,
    );
    await getAdminUserAvatar(app, admin, courier.userId).expect(HttpStatus.OK);

    await deleteAdminUser(app, admin, courier.userId).expect(HttpStatus.OK);
    await getAdminUserAvatar(app, admin, courier.userId).expect(HttpStatus.NOT_FOUND);
    expect(await findUserAvatarRow(db, courier.userId)).toBeNull();

    const adminSelfId = (await createRoleSession(app, db, ROLE.ADMIN, '9')).userId;
    await getAdminUserAvatar(app, admin, adminSelfId).expect(HttpStatus.NOT_FOUND);

    const orderId = await placeConfirmedOrder(app, db, clientCookies);
    await assignCourier(app, db, orderId);
    const courierPath = `${CLIENT_ORDER_COURIER_ROUTES.BASE}/${CLIENT_ORDER_COURIER_ROUTES.COURIER.replace(ORDER_ID_ROUTE_PARAM, String(orderId))}`;
    expect(
      (await getApi(app, courierPath).set(COOKIE_HEADER, clientCookies).expect(HttpStatus.OK)).body
        .courier.avatarUrl,
    ).toBeNull();
    expect(
      (await getOrders(app, clientCookies).expect(HttpStatus.OK)).body.items[0],
    ).not.toHaveProperty('avatarUrl');
    expect(
      (
        await getApi(app, `${ORDERS_ROUTES.BASE}/${orderId}`)
          .set(COOKIE_HEADER, clientCookies)
          .expect(HttpStatus.OK)
      ).body,
    ).not.toHaveProperty('avatarUrl');
    expect(
      (await getChatHistory(app, clientCookies, orderId).expect(HttpStatus.OK)).body,
    ).not.toHaveProperty('avatarUrl');
    const createdTicket = await postTicket(app, clientCookies, {
      topic: TICKET_TOPIC.ORDER_PROBLEM,
      orderId,
      message: 'Детали вопроса',
    }).expect(HttpStatus.CREATED);
    expect(createdTicket.body).not.toHaveProperty('avatarUrl');
    expect((await getTickets(app, clientCookies).expect(HttpStatus.OK)).body).not.toHaveProperty(
      'avatarUrl',
    );
    expect(
      (await getTicket(app, clientCookies, createdTicket.body.id).expect(HttpStatus.OK)).body,
    ).not.toHaveProperty('avatarUrl');
  });
});
