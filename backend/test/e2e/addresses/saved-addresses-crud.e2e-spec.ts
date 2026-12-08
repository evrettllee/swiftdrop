import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import {
  deleteAddress,
  getAddresses,
  patchAddress,
  postAddress,
  VALID_SAVED_ADDRESS,
} from '@test/support/addresses';
import { createTestApp } from '@test/support/app';
import { resetTestData } from '@test/support/database';
import { MINSK_DELIVERY } from '@test/support/fixtures';
import { createRoleSession } from '@test/support/profile';

describe('Saved addresses CRUD, defaults, ordering, and validation (e2e)', () => {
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

  it('should list empty, create, edit, manage defaults without auto-reassign, order deterministically, and delete', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '1');

    const emptyRes = await getAddresses(app, client.cookies).expect(HttpStatus.OK);
    expect(emptyRes.body).toEqual([]);

    const first = await postAddress(app, client.cookies, {
      ...VALID_SAVED_ADDRESS,
      label: undefined,
      apartment: '',
    }).expect(HttpStatus.CREATED);
    expect(first.body).toMatchObject({
      label: null,
      apartment: null,
      isDefault: false,
      city: 'Минск',
    });

    const second = await postAddress(app, client.cookies, {
      label: 'Работа',
      city: 'Минск',
      street: 'пр-т Притыцкого',
      house: '83',
      ...MINSK_DELIVERY,
      isDefault: true,
    }).expect(HttpStatus.CREATED);
    expect(second.body.isDefault).toBe(true);

    const list1 = await getAddresses(app, client.cookies).expect(HttpStatus.OK);
    expect(list1.body.map((a: { addressId: number }) => a.addressId)).toEqual([
      second.body.addressId,
      first.body.addressId,
    ]);

    const updatedFirst = await patchAddress(app, client.cookies, first.body.addressId, {
      label: 'Дача',
      apartment: '9',
      isDefault: true,
    }).expect(HttpStatus.OK);
    expect(updatedFirst.body).toMatchObject({
      label: 'Дача',
      apartment: '9',
      isDefault: true,
    });
    expect(updatedFirst.body.updatedAt >= first.body.updatedAt).toBe(true);

    const list2 = await getAddresses(app, client.cookies).expect(HttpStatus.OK);
    expect(
      list2.body.map((a: { addressId: number; isDefault: boolean }) => [a.addressId, a.isDefault]),
    ).toEqual([
      [first.body.addressId, true],
      [second.body.addressId, false],
    ]);

    const cleared = await patchAddress(app, client.cookies, first.body.addressId, {
      label: '',
      apartment: null,
      isDefault: false,
    }).expect(HttpStatus.OK);
    expect(cleared.body).toMatchObject({ label: null, apartment: null, isDefault: false });

    await patchAddress(app, client.cookies, first.body.addressId, { isDefault: true }).expect(
      HttpStatus.OK,
    );
    await deleteAddress(app, client.cookies, first.body.addressId).expect(HttpStatus.NO_CONTENT);

    const afterDelete = await getAddresses(app, client.cookies).expect(HttpStatus.OK);
    expect(afterDelete.body).toEqual([
      expect.objectContaining({ addressId: second.body.addressId, isDefault: false }),
    ]);
  });

  it('should reject invalid coordinates, missing required fields, and unsupported fields', async () => {
    const client = await createRoleSession(app, db, ROLE.CLIENT, '2');

    await postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, latitude: 95 }).expect(
      HttpStatus.BAD_REQUEST,
    );
    await postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, longitude: -185 }).expect(
      HttpStatus.BAD_REQUEST,
    );
    await postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, city: '  ' }).expect(
      HttpStatus.BAD_REQUEST,
    );
    await postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, entrance: '3' }).expect(
      HttpStatus.BAD_REQUEST,
    );
    await postAddress(app, client.cookies, { ...VALID_SAVED_ADDRESS, userId: 999 }).expect(
      HttpStatus.BAD_REQUEST,
    );

    const created = await postAddress(app, client.cookies, VALID_SAVED_ADDRESS).expect(
      HttpStatus.CREATED,
    );
    await patchAddress(app, client.cookies, created.body.addressId, {}).expect(
      HttpStatus.BAD_REQUEST,
    );
    await patchAddress(app, client.cookies, created.body.addressId, { intercom: '12' }).expect(
      HttpStatus.BAD_REQUEST,
    );
  });
});
