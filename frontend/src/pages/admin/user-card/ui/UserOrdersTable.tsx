import { ArrowRightIcon } from '@phosphor-icons/react';
import { formatOrderNumber, OrderStatusBadge, STATUS_AUDIENCE } from '@/entities/order';
import { APP_CURRENCY, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { formatMoney, formatShortDate } from '@/shared/lib/format';
import {
  HEADER_SORT_DIRECTION,
  type HeaderSortDirection,
  headerSortState,
  nextHeaderSort,
  TABLE_ALIGN,
  TableCell,
  TableHeaderCell,
} from '@/shared/ui/table';
import { TruncatedText } from '@/shared/ui/truncated-text';
import type { RecentOrder } from '../api/admin-user-card';
import { USER_CARD_TEXTS as TEXTS } from '../config/texts';
import { USER_ORDER_SORT_KEY, type UserOrderSort, type UserOrderSortKey } from '../lib/orders-sort';

const EDGE_CELL_CLASS = 'first:ps-0 last:pe-0';

function Route({ order }: { order: RecentOrder }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <TruncatedText text={order.from} />
      <ArrowRightIcon
        size={ICON_SIZE.SMALL}
        weight={ICON_WEIGHT}
        aria-label={TEXTS.ROUTE_TO}
        className="shrink-0 text-fg-secondary"
      />
      <TruncatedText text={order.to} />
    </span>
  );
}

export function OrderPriceText({ price }: { price: number | null }) {
  return price === null ? null : (
    <span className="font-semibold whitespace-nowrap tabular-nums">
      {formatMoney(price, APP_CURRENCY)}
    </span>
  );
}

type UserOrdersTableProps = {
  orders: readonly RecentOrder[];
  hasPrice: boolean;
  sort: UserOrderSort;
  onSort: (sort: UserOrderSort) => void;
};

export function UserOrdersTable({ orders, hasPrice, sort, onSort }: UserOrdersTableProps) {
  const sortProps = (
    key: UserOrderSortKey,
    firstDirection: HeaderSortDirection = HEADER_SORT_DIRECTION.ASC,
  ) => ({
    sort: headerSortState(sort, key),
    onSort: () => onSort(nextHeaderSort(sort, key, firstDirection)),
  });

  return (
    <table aria-label={TEXTS.ORDERS} className="w-full border-collapse text-small">
      <thead>
        <tr>
          <TableHeaderCell
            className={EDGE_CELL_CLASS}
            {...sortProps(USER_ORDER_SORT_KEY.ORDER, HEADER_SORT_DIRECTION.DESC)}
          >
            {TEXTS.COLUMN_ORDER}
          </TableHeaderCell>
          <TableHeaderCell className={EDGE_CELL_CLASS} {...sortProps(USER_ORDER_SORT_KEY.ROUTE)}>
            {TEXTS.COLUMN_ROUTE}
          </TableHeaderCell>
          {hasPrice ? (
            <TableHeaderCell
              align={TABLE_ALIGN.END}
              className={EDGE_CELL_CLASS}
              {...sortProps(USER_ORDER_SORT_KEY.PRICE, HEADER_SORT_DIRECTION.DESC)}
            >
              {TEXTS.COLUMN_SUM}
            </TableHeaderCell>
          ) : null}
          <TableHeaderCell
            className={`min-w-38 ${EDGE_CELL_CLASS}`}
            {...sortProps(USER_ORDER_SORT_KEY.STATUS)}
          >
            {TEXTS.COLUMN_STATUS}
          </TableHeaderCell>
        </tr>
      </thead>
      <tbody>
        {orders.map((order) => (
          <tr key={order.orderId} className="[&:last-child>td]:border-b-0">
            <TableCell className={EDGE_CELL_CLASS}>
              <span className="flex flex-col">
                <span className="text-body font-semibold whitespace-nowrap tabular-nums">
                  {formatOrderNumber(order.orderId)}
                </span>
                <span className="text-caption text-fg-secondary tabular-nums">
                  {formatShortDate(order.createdAt)}
                </span>
              </span>
            </TableCell>
            <TableCell className={`max-w-0 w-full ${EDGE_CELL_CLASS}`}>
              <Route order={order} />
            </TableCell>
            {hasPrice ? (
              <TableCell align={TABLE_ALIGN.END} className={EDGE_CELL_CLASS}>
                <OrderPriceText price={order.price} />
              </TableCell>
            ) : null}
            <TableCell className={EDGE_CELL_CLASS}>
              <OrderStatusBadge status={order.status} audience={STATUS_AUDIENCE.STAFF} />
            </TableCell>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
