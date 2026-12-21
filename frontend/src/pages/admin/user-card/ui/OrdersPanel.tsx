import { useMemo, useState } from 'react';
import { MANAGED_ROLE } from '@/entities/admin-user';
import { formatOrderNumber, OrderStatusBadge, STATUS_AUDIENCE } from '@/entities/order';
import { formatShortDay } from '@/shared/lib/format';
import { Panel } from '@/shared/ui/panel';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { TruncatedText } from '@/shared/ui/truncated-text';
import type { AdminUserCard, RecentOrder } from '../api/admin-user-card';
import { USER_CARD_TEXTS as TEXTS } from '../config/texts';
import { ordersSummary } from '../lib/card-view';
import {
  DEFAULT_USER_ORDER_SORT,
  sortRecentOrders,
  type UserOrderSort,
  userOrderSortOptions,
} from '../lib/orders-sort';
import { OrderPriceText, UserOrdersTable } from './UserOrdersTable';

function OrdersList({ orders }: { orders: readonly RecentOrder[] }) {
  return (
    <ul aria-label={TEXTS.ORDERS} className="flex flex-col">
      {orders.map((order) => (
        <li
          key={order.orderId}
          className="flex flex-col gap-1 border-b border-border py-3 first:pt-0 last:border-b-0 last:pb-0"
        >
          <span className="flex items-center justify-between gap-3">
            <span className="font-semibold tabular-nums">
              {formatOrderNumber(order.orderId)}
              <span className="text-caption font-normal text-fg-secondary">
                {` · ${formatShortDay(order.createdAt)}`}
              </span>
            </span>
            <OrderStatusBadge status={order.status} audience={STATUS_AUDIENCE.STAFF} />
          </span>
          <span className="flex items-center justify-between gap-3">
            <TruncatedText
              text={`${order.from} → ${order.to}`}
              className="text-small text-fg-secondary"
            />
            <OrderPriceText price={order.price} />
          </span>
        </li>
      ))}
    </ul>
  );
}

type OrdersPanelProps = {
  card: AdminUserCard;
  isDesktop: boolean;
};

export function OrdersPanel({ card, isDesktop }: OrdersPanelProps) {
  const isCourier = card.role === MANAGED_ROLE.COURIER;
  const hasPrice = !isCourier;
  const [sort, setSort] = useState<UserOrderSort>(DEFAULT_USER_ORDER_SORT);
  const orders = useMemo(
    () => sortRecentOrders(card.orders.recent, sort),
    [card.orders.recent, sort],
  );
  const sortOptions = useMemo(() => userOrderSortOptions(hasPrice), [hasPrice]);
  const summary = ordersSummary(card);

  return (
    <Panel
      title={isCourier ? TEXTS.DELIVERIES : TEXTS.ORDERS}
      aside={
        summary === null ? undefined : (
          <span className="text-small text-fg-secondary tabular-nums">{summary}</span>
        )
      }
    >
      {orders.length === 0 ? (
        <p className="text-small text-fg-secondary">
          {isCourier ? TEXTS.NO_DELIVERIES : TEXTS.NO_ORDERS}
        </p>
      ) : null}
      {orders.length > 0 && isDesktop ? (
        <UserOrdersTable orders={orders} hasPrice={hasPrice} sort={sort} onSort={setSort} />
      ) : null}
      {orders.length > 0 && !isDesktop ? (
        <div className="flex flex-col gap-3">
          {orders.length > 1 ? (
            <Select<UserOrderSort>
              label={TEXTS.SORT}
              labelMode={SELECT_LABEL.HIDDEN}
              options={sortOptions}
              value={sort}
              onChange={setSort}
            />
          ) : null}
          <OrdersList orders={orders} />
        </div>
      ) : null}
    </Panel>
  );
}
