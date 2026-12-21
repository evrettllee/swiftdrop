import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { TICKET_TOPIC } from '@/common/enums/support-ticket.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { users } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER, registerUser } from '@test/support/auth';
import { placeConfirmedOrder } from '@test/support/chat';
import { assignOrder } from '@test/support/couriers';
import { getApi } from '@test/support/http';
import { getManagerOrder } from '@test/support/manager';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';
import {
  createCourierWithProfile,
  createMemoryStorageGateway,
  createTransparentPng,
  uploadOwnAvatar,
} from '@test/support/profile-avatars';
import { postTicket } from '@test/support/support-tickets';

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

describe('Contextual manager avatar access (e2e)', () => {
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

  it('should authorize manager order participant and support ticket author avatars', async () => {
    const manager = await createRoleSession(app, db, ROLE.MANAGER, '30');
    const client = await registerUser(app);
    const courier = await createCourierWithProfile(app, db, '31');
    const orderId = await placeConfirmedOrder(app, db, client.cookies);
    await uploadOwnAvatar(app, client.cookies, await createTransparentPng(16, 16)).expect(
      HttpStatus.OK,
    );
    await uploadOwnAvatar(app, courier.cookies, await createTransparentPng(18, 18)).expect(
      HttpStatus.OK,
    );
    await assignOrder(db, orderId, courier.courierProfileId, ORDER_STATUS.COURIER_ASSIGNED);

    const details = await getManagerOrder(app, manager.cookies, orderId).expect(HttpStatus.OK);
    const clientUrl = details.body.client.avatarUrl as string;
    const courierUrl = details.body.courier.avatarUrl as string;
    expect(clientUrl).toContain(`/api/manager/orders/${orderId}/client/avatar?v=`);
    expect(courierUrl).toContain(`/api/manager/couriers/${courier.courierProfileId}/avatar?v=`);
    assertPrivateWebp(
      (await getByUrl(app, clientUrl, manager.cookies).expect(HttpStatus.OK)).headers,
    );
    assertPrivateWebp(
      (await getByUrl(app, courierUrl, manager.cookies).expect(HttpStatus.OK)).headers,
    );
    await getByUrl(app, clientUrl, null).expect(HttpStatus.UNAUTHORIZED);
    await getByUrl(app, clientUrl, client.cookies).expect(HttpStatus.FORBIDDEN);
    await getByUrl(app, clientUrl, courier.cookies).expect(HttpStatus.FORBIDDEN);

    const clientTicket = await postTicket(app, client.cookies, {
      topic: TICKET_TOPIC.ORDER_PROBLEM,
      orderId,
      message: 'Вопрос клиента',
    }).expect(HttpStatus.CREATED);
    const courierTicket = await postTicket(app, courier.cookies, {
      topic: TICKET_TOPIC.APP,
      message: 'Вопрос курьера',
    }).expect(HttpStatus.CREATED);
    const clientTicketBody = (
      await getApi(app, `manager/support/tickets/${clientTicket.body.id}`)
        .set(COOKIE_HEADER, manager.cookies)
        .expect(HttpStatus.OK)
    ).body;
    const courierTicketBody = (
      await getApi(app, `manager/support/tickets/${courierTicket.body.id}`)
        .set(COOKIE_HEADER, manager.cookies)
        .expect(HttpStatus.OK)
    ).body;
    const clientAuthorUrl = clientTicketBody.author.avatarUrl as string;
    const courierAuthorUrl = courierTicketBody.author.avatarUrl as string;
    assertPrivateWebp(
      (await getByUrl(app, clientAuthorUrl, manager.cookies).expect(HttpStatus.OK)).headers,
    );
    assertPrivateWebp(
      (await getByUrl(app, courierAuthorUrl, manager.cookies).expect(HttpStatus.OK)).headers,
    );
    await getByUrl(app, clientAuthorUrl, null).expect(HttpStatus.UNAUTHORIZED);
    await getByUrl(app, clientAuthorUrl, client.cookies).expect(HttpStatus.FORBIDDEN);
    await getByUrl(app, courierAuthorUrl, courier.cookies).expect(HttpStatus.FORBIDDEN);

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, courier.userId));
    const blockedTicket = await getApi(app, `manager/support/tickets/${courierTicket.body.id}`)
      .set(COOKIE_HEADER, manager.cookies)
      .expect(HttpStatus.OK);
    expect(blockedTicket.body.author.avatarUrl).toBeNull();
    await getByUrl(app, courierAuthorUrl, manager.cookies).expect(HttpStatus.NOT_FOUND);
    const blockedOrder = await getManagerOrder(app, manager.cookies, orderId).expect(HttpStatus.OK);
    expect(blockedOrder.body.courier.avatarUrl).toBeNull();
  });
});
