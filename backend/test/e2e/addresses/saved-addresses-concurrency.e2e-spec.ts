import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { addresses } from '@/database/schema';
import { SAVED_ADDRESSES_MAX_COUNT } from '@/modules/addresses/constants/addresses.constants';
import {
  getAddresses,
  patchAddress,
  postAddress,
  VALID_SAVED_ADDRESS,
} from '@test/support/addresses';
import { createAdmin } from '@test/support/admin';
import { deleteAdminUser } from '@test/support/admin-access';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { sortedStatuses } from '@test/support/http';
import { createRoleSession } from '@test/support/profile';

describe('Saved addresses 20-limit and concurrency invariants (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should enforce the 20-address limit transactionally under concurrent creation', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');

    for (let i = 0; i < SAVED_ADDRESSES_MAX_COUNT - 1; i += 1) {
      await postAddress(app, client.cookies, {
        ...VALID_SAVED_ADDRESS,
        house: String(i + 1),
      }).expect(HttpStatus.CREATED);
    }

    const race = await Promise.all([
      postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, house: '20a' }),
      postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, house: '20b' }),
    ]);

    expect(sortedStatuses(race)).toEqual([HttpStatus.CREATED, HttpStatus.CONFLICT]);
    await postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, house: '21' }).expect(
      HttpStatus.CONFLICT,
    );
    expect(await getAddresses(app, client.cookies).expect(HttpStatus.OK)).toHaveProperty(
      'body.length',
      SAVED_ADDRESSES_MAX_COUNT,
    );
  });

  it('should maintain at most one default under concurrent creates, switches, DB constraints, and account deletion', async () => {
    const admin = await createAdmin(app, db);
    const client = await createRoleSession(app, db, ROLE.CLIENT, '2');

    const createdRace = await Promise.all([
      postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, label: 'A', isDefault: true }),
      postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, label: 'B', isDefault: true }),
      postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, label: 'C', isDefault: true }),
    ]);
    expect(createdRace.every((res) => res.status === HttpStatus.CREATED)).toBe(true);

    const rowsAfterCreate = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, client.userId));
    expect(rowsAfterCreate.filter((r) => r.isDefault)).toHaveLength(1);

    const switchRace = await Promise.all(
      createdRace.map((res) =>
        patchAddress(app, client.cookies, res.body.addressId, { isDefault: true }),
      ),
    );
    expect(switchRace.every((res) => res.status === HttpStatus.OK)).toBe(true);

    const rowsAfterSwitch = await db
      .select()
      .from(addresses)
      .where(eq(addresses.userId, client.userId));
    expect(rowsAfterSwitch.filter((r) => r.isDefault)).toHaveLength(1);

    await expect(
      db.insert(addresses).values({
        userId: client.userId,
        city: 'Минск',
        street: 'ул. Немига',
        house: '1',
        latitude: 53.9,
        longitude: 27.56,
        isDefault: true,
      }),
    ).rejects.toThrow();

    const targetId = createdRace[0].body.addressId as number;
    const [patchRes, deleteRes] = await Promise.all([
      patchAddress(app, client.cookies, targetId, { label: 'Гонка' }),
      deleteAdminUser(app, admin, client.userId),
    ]);
    expect(deleteRes.status).toBe(HttpStatus.OK);
    expect([HttpStatus.OK, HttpStatus.UNAUTHORIZED]).toContain(patchRes.status);
    expect(await db.select().from(addresses).where(eq(addresses.userId, client.userId))).toEqual(
      [],
    );
  });
});
