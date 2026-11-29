import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq, isNull } from 'drizzle-orm';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { addresses } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { ORDERS_ROUTES } from '@/modules/orders/constants/orders.constants';
import {
  deleteAddress,
  getAddresses,
  patchAddress,
  postAddress,
  VALID_SAVED_ADDRESS,
} from '@test/support/addresses';
import { createAdmin } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { COOKIE_HEADER } from '@test/support/auth';
import { MINSK_DELIVERY, MINSK_PICKUP, MOSCOW, ROUTE, SMALL_PACKAGE } from '@test/support/fixtures';
import { getApi } from '@test/support/http';
import { postOrder, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

function toOrderPoint(saved: {
  city: string;
  street: string;
  house: string;
  apartment: string | null;
  latitude: number;
  longitude: number;
}) {
  return {
    city: saved.city,
    street: saved.street,
    house: saved.house,
    apartment: saved.apartment ?? undefined,
    latitude: saved.latitude,
    longitude: saved.longitude,
  };
}

describe('Saved addresses checkout integration and account anonymization (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    getRoute.mockResolvedValue(ROUTE);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should allow saving outside-zone addresses, validate zones at checkout, and preserve order snapshots across edits and deletes', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');

    const outsideZone = await postAddress(app, client.cookies, {
      label: 'Москва',
      city: 'Москва',
      street: 'ул. Тверская',
      house: '1',
      ...MOSCOW,
    }).expect(HttpStatus.CREATED);

    const pickupSaved = await postAddress(app, client.cookies, {
      label: 'Откуда',
      city: 'Минск',
      street: 'ул. Свердлова',
      house: '13а',
      apartment: '2',
      ...MINSK_PICKUP,
    }).expect(HttpStatus.CREATED);
    const deliverySaved = await postAddress(app, client.cookies, {
      label: 'Куда',
      city: 'Минск',
      street: 'пр-т Притыцкого',
      house: '83',
      apartment: '47',
      ...MINSK_DELIVERY,
    }).expect(HttpStatus.CREATED);

    await postOrder(app, client.cookies, {
      pickup: toOrderPoint(outsideZone.body),
      delivery: toOrderPoint(deliverySaved.body),
      recipient: { name: 'Ирина Козлова', phone: '+375291234567' },
      package: SMALL_PACKAGE,
    }).expect(HttpStatus.UNPROCESSABLE_ENTITY);

    const orderPayload = {
      pickup: toOrderPoint(pickupSaved.body),
      delivery: toOrderPoint(deliverySaved.body),
      recipient: { name: 'Ирина Козлова', phone: '+375291234567' },
      package: SMALL_PACKAGE,
    };

    const activeOrder = await postOrder(app, client.cookies, orderPayload).expect(
      HttpStatus.CREATED,
    );
    const completedOrder = await postOrder(app, client.cookies, orderPayload).expect(
      HttpStatus.CREATED,
    );
    await setOrderStatus(db, completedOrder.body.orderId, ORDER_STATUS.DELIVERED);

    await patchAddress(app, client.cookies, pickupSaved.body.addressId, {
      street: 'ул. Изменённая',
      house: '999',
    }).expect(HttpStatus.OK);
    await deleteAddress(app, client.cookies, deliverySaved.body.addressId).expect(
      HttpStatus.NO_CONTENT,
    );

    for (const orderId of [activeOrder.body.orderId, completedOrder.body.orderId]) {
      const details = await getApi(app, `${ORDERS_ROUTES.BASE}/${orderId}`)
        .set(COOKIE_HEADER, client.cookies)
        .expect(HttpStatus.OK);
      expect(details.body.pickup).toMatchObject({ street: 'ул. Свердлова', house: '13а' });
      expect(details.body.delivery).toMatchObject({ street: 'пр-т Притыцкого', house: '83' });
    }
  });

  it('should remove only the anonymized client saved addresses while keeping other clients and order snapshots intact', async () => {
    const admin = await createAdmin(app, db);
    const targetClient = await createRoleSession(app, db, ROLE.CLIENT, '3');
    const otherClient = await createRoleSession(app, db, ROLE.CLIENT, '4');

    await postAddress(app, targetClient.cookies, VALID_SAVED_ADDRESS).expect(HttpStatus.CREATED);
    await postAddress(app, otherClient.cookies, { ...VALID_SAVED_ADDRESS, label: 'Чужой' }).expect(
      HttpStatus.CREATED,
    );

    const orderRes = await postOrder(app, targetClient.cookies, {
      pickup: { city: 'Минск', street: 'ул. Ленина', house: '1', ...MINSK_PICKUP },
      delivery: { city: 'Минск', street: 'ул. Немига', house: '5', ...MINSK_DELIVERY },
      recipient: { name: 'Ирина Козлова', phone: '+375291234567' },
      package: SMALL_PACKAGE,
    }).expect(HttpStatus.CREATED);
    await setOrderStatus(db, orderRes.body.orderId, ORDER_STATUS.DELIVERED);

    const snapshotsBefore = await db.select().from(addresses).where(isNull(addresses.userId));
    await deleteAdminUser(app, admin, targetClient.userId).expect(HttpStatus.OK);

    expect(
      await db.select().from(addresses).where(eq(addresses.userId, targetClient.userId)),
    ).toEqual([]);
    expect(await getAddresses(app, otherClient.cookies).expect(HttpStatus.OK)).toHaveProperty(
      'body.length',
      1,
    );
    expect(await db.select().from(addresses).where(isNull(addresses.userId))).toHaveLength(
      snapshotsBefore.length,
    );
  });
});
