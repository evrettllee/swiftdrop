import { MANUAL_ASSIGNMENT_DEADLINE_MS } from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { type ManagerOrderRow, toManagerOrderListItem } from './manager-order.mapper';

const NOW = new Date('2026-10-29T08:15:00.000Z');
const ROW: ManagerOrderRow = {
  orderId: 7,
  createdAt: new Date('2026-10-29T08:00:00.000Z'),
  paidAt: new Date('2026-10-29T08:01:00.000Z'),
  confirmedAt: new Date('2026-10-29T08:02:00.000Z'),
  status: ORDER_STATUS.COURIER_ASSIGNED,
  statusChangedAt: new Date('2026-10-29T08:10:00.000Z'),
  price: '12.50',
  client: { firstName: 'Анна', lastName: 'Ковалёва', phone: '+375291234567' },
  pickup: { street: 'Ленина', house: '1' },
  delivery: { street: 'Сурганова', house: '57Б' },
  courierId: 3,
  courier: { firstName: 'Дмитрий', lastName: 'Соколов' },
  fragile: true,
  paymentState: 'paid',
};

describe('toManagerOrderListItem', () => {
  it('should give the row of the table with full names and the whole phone', () => {
    expect(toManagerOrderListItem(ROW, NOW)).toEqual({
      id: 7,
      createdAt: ROW.createdAt,
      status: ORDER_STATUS.COURIER_ASSIGNED,
      statusChangedAt: ROW.statusChangedAt,
      price: 12.5,
      client: { name: 'Анна Ковалёва', phone: '+375291234567' },
      route: { from: { street: 'Ленина', house: '1' }, to: { street: 'Сурганова', house: '57Б' } },
      courier: { id: 3, name: 'Дмитрий Соколов' },
      fragile: true,
      paymentState: 'paid',
      actions: {
        canConfirm: false,
        canReject: false,
        canAssign: false,
        canReassign: true,
        canRestartAutoAssign: false,
        canCancel: true,
      },
      actionsExpireAt: null,
    });
  });

  it('should disable manual assignment on expired awaiting rows using paidAt', () => {
    const expiredPaidAt = new Date(NOW.getTime() - MANUAL_ASSIGNMENT_DEADLINE_MS);
    const item = toManagerOrderListItem(
      {
        ...ROW,
        status: ORDER_STATUS.AWAITING_MANUAL_ASSIGNMENT,
        courierId: null,
        courier: null,
        paidAt: expiredPaidAt,
        confirmedAt: expiredPaidAt,
      },
      NOW,
    );

    expect(item.actions).toEqual({
      canConfirm: false,
      canReject: false,
      canAssign: false,
      canReassign: false,
      canRestartAutoAssign: false,
      canCancel: true,
    });
    expect(item.actionsExpireAt).toBeNull();
  });

  it('should give no courier before one is assigned', () => {
    expect(
      toManagerOrderListItem({ ...ROW, courierId: null, courier: null }, NOW).courier,
    ).toBeNull();
  });

  it('should carry no other field of the user', () => {
    expect(Object.keys(toManagerOrderListItem(ROW, NOW).client)).toEqual(['name', 'phone']);
  });

  it('should allow confirm only when awaiting confirmation and payment is not blocked', () => {
    const base = {
      ...ROW,
      status: ORDER_STATUS.AWAITING_CONFIRMATION,
      paidAt: new Date(NOW.getTime() - 60_000),
      confirmedAt: null,
      courierId: null,
      courier: null,
    };

    expect(toManagerOrderListItem(base, NOW).actions.canConfirm).toBe(true);
    expect(toManagerOrderListItem({ ...base, confirmBlocked: true }, NOW).actions.canConfirm).toBe(
      false,
    );
    expect(
      toManagerOrderListItem({ ...base, paymentState: 'refunded' }, NOW).actions.canConfirm,
    ).toBe(false);
  });
});
