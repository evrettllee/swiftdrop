import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { addresses, users } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import {
  deleteAddress,
  getAddresses,
  patchAddress,
  postAddress,
  VALID_SAVED_ADDRESS,
} from '@test/support/addresses';
import { createTestApp } from '@test/support/app';
import { ROUTE } from '@test/support/fixtures';
import { placeOrders } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';
import { createRoleSession } from '@test/support/profile';

describe('Saved addresses authorization, ownership, and snapshot isolation (e2e)', () => {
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

  it('should reject unauthenticated requests, non-client roles, and blocked or deleted clients', async () => {
    await getAddresses(app).expect(HttpStatus.UNAUTHORIZED);
    await postAddress(app, undefined, VALID_SAVED_ADDRESS).expect(HttpStatus.UNAUTHORIZED);
    await patchAddress(app, undefined, 1, { city: 'Гродно' }).expect(HttpStatus.UNAUTHORIZED);
    await deleteAddress(app, undefined, 1).expect(HttpStatus.UNAUTHORIZED);

    for (const role of [ROLE.COURIER, ROLE.MANAGER, ROLE.ADMIN]) {
      const staff = await createRoleSession(app, db, role, '1');
      await getAddresses(app, staff.cookies).expect(HttpStatus.FORBIDDEN);
      await postAddress(app, staff.cookies, VALID_SAVED_ADDRESS).expect(HttpStatus.FORBIDDEN);
      await patchAddress(app, staff.cookies, 1, { city: 'Гродно' }).expect(HttpStatus.FORBIDDEN);
      await deleteAddress(app, staff.cookies, 1).expect(HttpStatus.FORBIDDEN);
    }

    const client = await createRoleSession(app, db, ROLE.CLIENT, '3');
    const saved = await postAddress(app, client.cookies, VALID_SAVED_ADDRESS).expect(
      HttpStatus.CREATED,
    );

    await db.update(users).set({ isBlocked: true }).where(eq(users.userId, client.userId));
    await getAddresses(app, client.cookies).expect(HttpStatus.UNAUTHORIZED);
    await patchAddress(app, client.cookies, saved.body.addressId, { city: 'Витебск' }).expect(
      HttpStatus.UNAUTHORIZED,
    );

    await db
      .update(users)
      .set({ isBlocked: false, deletedAt: new Date() })
      .where(eq(users.userId, client.userId));
    await deleteAddress(app, client.cookies, saved.body.addressId).expect(HttpStatus.UNAUTHORIZED);
  });

  it('should enforce ownership at DB level and isolate historical order snapshots', async () => {
    const owner = await createRoleSession(app, db, ROLE.CLIENT, '4');
    const other = await createRoleSession(app, db, ROLE.CLIENT, '5');

    const ownerAddress = await postAddress(app, owner.cookies, VALID_SAVED_ADDRESS).expect(
      HttpStatus.CREATED,
    );
    await placeOrders(app, owner.cookies, 1);
    const snapshotRows = await db.select().from(addresses);
    const snapshot = snapshotRows.find((r) => r.userId === null);
    expect(snapshot).toBeDefined();

    const otherList = await getAddresses(app, other.cookies).expect(HttpStatus.OK);
    expect(otherList.body).toEqual([]);

    await patchAddress(app, other.cookies, ownerAddress.body.addressId, { city: 'Гомель' }).expect(
      HttpStatus.NOT_FOUND,
    );
    await deleteAddress(app, other.cookies, ownerAddress.body.addressId).expect(
      HttpStatus.NOT_FOUND,
    );

    await patchAddress(app, owner.cookies, snapshot!.addressId, { city: 'Гомель' }).expect(
      HttpStatus.NOT_FOUND,
    );
    await deleteAddress(app, owner.cookies, snapshot!.addressId).expect(HttpStatus.NOT_FOUND);

    await expect(
      db.insert(addresses).values({
        userId: null,
        city: 'Минск',
        street: 'ул. Орловская',
        house: '1',
        latitude: 53.9,
        longitude: 27.56,
        isDefault: true,
      }),
    ).rejects.toThrow();
  });
});
