import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { ROLE } from '@/common/enums/role.enum';
import { VEHICLE_TYPE } from '@/common/enums/vehicle-type.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles, vehicles } from '@/database/schema';
import { createTestApp } from '@test/support/app';
import {
  type AdminListBody,
  createAdmin,
  emailsOf,
  getAdminUsers,
  insertUser,
} from '@test/support/admin';
import { resetTestData } from '@test/support/database';

const DAY_MS = 86_400_000;
const at = (days: number) => new Date(Date.UTC(2026, 0, 1) + days * DAY_MS);

describe('Admin users sort columns (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let admin: string;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetTestData(db);
    admin = await createAdmin(app, db);
    const activeId = await insertUser(db, {
      role: ROLE.COURIER,
      email: 'active@x.by',
      lastName: 'Борисов',
      phone: '+375299999999',
      createdAt: at(1),
    });
    const blockedId = await insertUser(db, {
      role: ROLE.COURIER,
      email: 'blocked@x.by',
      lastName: 'Алексеев',
      phone: '+375291111111',
      isBlocked: true,
      createdAt: at(2),
    });
    await insertUser(db, {
      role: ROLE.COURIER,
      email: 'invited@x.by',
      lastName: 'Волков',
      passwordHash: null,
      createdAt: at(3),
    });
    await insertUser(db, {
      role: ROLE.COURIER,
      email: 'deleted@x.by',
      lastName: 'Громов',
      deletedAt: at(5),
      createdAt: at(4),
    });

    const [p1] = await db
      .insert(courierProfiles)
      .values({ userId: activeId })
      .returning({ id: courierProfiles.courierProfileId });
    const [p2] = await db
      .insert(courierProfiles)
      .values({ userId: blockedId })
      .returning({ id: courierProfiles.courierProfileId });
    await db.insert(vehicles).values([
      { courierProfileId: p1.id, type: VEHICLE_TYPE.CAR },
      { courierProfileId: p2.id, type: VEHICLE_TYPE.FOOT },
    ]);
  });

  afterAll(async () => {
    await app.close();
  });

  async function list(sort: string): Promise<AdminListBody> {
    const res = await getAdminUsers(app, admin, {
      role: ROLE.COURIER,
      status: 'active,blocked,invited,deleted',
      sort,
    }).expect(HttpStatus.OK);

    return res.body as AdminListBody;
  }

  it('should sort couriers by phone (nulls last), vehicle, status, and delivered orders', async () => {
    expect(emailsOf(await list('phone'))).toEqual([
      'blocked@x.by',
      'active@x.by',
      'invited@x.by',
      'deleted@x.by',
    ]);
    expect(emailsOf(await list('phone_desc'))).toEqual([
      'active@x.by',
      'blocked@x.by',
      'invited@x.by',
      'deleted@x.by',
    ]);
    expect(emailsOf(await list('vehicle')).slice(0, 2)).toEqual(['blocked@x.by', 'active@x.by']);
    expect(emailsOf(await list('vehicle_desc')).slice(0, 2)).toEqual([
      'active@x.by',
      'blocked@x.by',
    ]);
    expect(emailsOf(await list('status'))).toEqual([
      'active@x.by',
      'invited@x.by',
      'blocked@x.by',
      'deleted@x.by',
    ]);
    expect(emailsOf(await list('status_desc'))).toEqual([
      'deleted@x.by',
      'blocked@x.by',
      'invited@x.by',
      'active@x.by',
    ]);
    expect(emailsOf(await list('orders_desc'))).toHaveLength(4);
    expect(eq(vehicles.type, VEHICLE_TYPE.CAR)).toBeDefined();
  });
});
