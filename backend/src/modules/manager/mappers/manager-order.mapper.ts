import { fullPersonName } from '@/common/utils/person-name';
import type { OrderStatus } from '@/common/enums/order-status.enum';
import { type PaymentState, PAYMENT_STATE } from '../constants/manager-orders.constants';
import type { ManagerOrderListItem, ManagerOrderStreet } from '../types/manager-orders.types';
import { nextActionsChangeAt, toActions } from '../utils/order-detail-rules';

type PersonName = { firstName: string; lastName: string };

export type ManagerOrderRow = {
  orderId: number;
  createdAt: Date;
  paidAt: Date | null;
  confirmedAt: Date | null;
  status: OrderStatus;
  statusChangedAt: Date;
  price: string;
  client: PersonName & { phone: string | null };
  pickup: ManagerOrderStreet;
  delivery: ManagerOrderStreet;
  courierId: number | null;
  courier: PersonName | null;
  fragile: boolean;
  paymentState: PaymentState;
  confirmBlocked?: boolean;
};

function fullName({ firstName, lastName }: PersonName): string {
  return fullPersonName(firstName, lastName);
}

export function toManagerOrderListItem(
  row: ManagerOrderRow,
  now: Date = new Date(),
): ManagerOrderListItem {
  return {
    id: row.orderId,
    createdAt: row.createdAt,
    status: row.status,
    statusChangedAt: row.statusChangedAt,
    price: Number(row.price),
    client: { name: fullName(row.client), phone: row.client.phone },
    route: { from: row.pickup, to: row.delivery },
    courier:
      row.courierId === null || row.courier === null
        ? null
        : { id: row.courierId, name: fullName(row.courier) },
    fragile: row.fragile,
    paymentState: row.paymentState,
    actions: toActions(
      row.status,
      row.paidAt,
      row.confirmedAt,
      now,
      row.confirmBlocked ?? row.paymentState !== PAYMENT_STATE.PAID,
    ),
    actionsExpireAt: nextActionsChangeAt(row.status, row.paidAt, row.confirmedAt, now),
  };
}
