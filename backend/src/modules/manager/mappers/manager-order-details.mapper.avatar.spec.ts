import {
  DETAILS_AT as AT,
  DETAILS_LATER as LATER,
  MANAGER_ORDER_DETAILS_ROWS as ROWS,
} from './manager-order-details.fixture';
import { toManagerOrderDetails } from './manager-order-details.mapper';

describe('toManagerOrderDetails participant avatars', () => {
  it('should build versioned participant avatar URLs and hide blocked or deleted users', () => {
    const visible = toManagerOrderDetails(ROWS);
    expect(visible.client.avatarUrl).toBe(
      `/api/manager/orders/241/client/avatar?v=${AT.getTime()}`,
    );
    expect(visible.courier?.avatarUrl).toBe(`/api/manager/couriers/3/avatar?v=${LATER.getTime()}`);

    const hidden = toManagerOrderDetails({
      ...ROWS,
      order: {
        ...ROWS.order,
        client: { ...ROWS.order.client, isBlocked: true },
        courier: { ...ROWS.order.courier, deletedAt: LATER },
      },
    });
    expect(hidden.client.avatarUrl).toBeNull();
    expect(hidden.courier?.avatarUrl).toBeNull();
  });
});
