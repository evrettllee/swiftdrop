import { HttpStatus } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { eq } from 'drizzle-orm';
import { MANUAL_ASSIGNMENT_DEADLINE_MS } from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders } from '@/database/schema';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { createTestApp } from '@test/support/app';
import { registerUser } from '@test/support/auth';
import { markPaidConfirmedOrder } from '@test/support/expiration';
import { createManager, getManagerOrders, type ManagerListBody } from '@test/support/manager';
import { placeOrders, setOrderStatus } from '@test/support/orders';
import { resetServiceArea } from '@test/support/pricing';

const SECOND_MS = 1000;

describe('Manager orders list server-authoritative actions (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;
  let manager: string;
  let orderIds: number[];
  const getRoute = jest.fn();

  beforeAll(async () => {
    app = await createTestApp([{ token: OsrmService, useValue: { getRoute } }]);
    db = app.get<Database>(DRIZZLE);
  });

  beforeEach(async () => {
    await resetServiceArea(db, getRoute);
    const { cookies } = await registerUser(app);
    orderIds = await placeOrders(app, cookies, 2);
    manager = await createManager(app, db);
  });

  afterAll(async () => {
    await app.close();
  });

  it('should return canAssign=false for overdue manual orders and actionsExpireAt for active windows', async () => {
    const expiredPaidAt = new Date(Date.now() - MANUAL_ASSIGNMENT_DEADLINE_MS - 60_000);
    const activePaidAt = new Date(Date.now() - 12 * 60_000);
    await markPaidConfirmedOrder(db, orderIds[0], expiredPaidAt);
    await setOrderStatus(db, orderIds[0], ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);
    await markPaidConfirmedOrder(db, orderIds[1], activePaidAt);
    await setOrderStatus(db, orderIds[1], ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT);

    const response = await getManagerOrders(app, manager, { status: 'attention' }).expect(
      HttpStatus.OK,
    );
    const { items } = response.body as ManagerListBody;
    const expiredItem = items.find((item) => item.id === orderIds[0]);
    const activeItem = items.find((item) => item.id === orderIds[1]);

    expect(expiredItem?.actions).toMatchObject({ canAssign: false, canCancel: true });
    expect(expiredItem?.actionsExpireAt).toBeNull();
    expect(activeItem?.actions).toMatchObject({ canAssign: true, canCancel: true });
    expect(activeItem?.actionsExpireAt).toBe(
      new Date(activePaidAt.getTime() + MANUAL_ASSIGNMENT_DEADLINE_MS).toISOString(),
    );

    const [row] = await db.select().from(orders).where(eq(orders.orderId, orderIds[0]));
    expect(Math.abs(Date.now() - (row.paidAt?.getTime() ?? 0))).toBeGreaterThan(
      MANUAL_ASSIGNMENT_DEADLINE_MS - SECOND_MS,
    );
  });
});
