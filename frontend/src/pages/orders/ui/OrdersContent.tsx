import { LIST_STATUS } from '@/shared/config';
import { LIST_PAGE_SIZE } from '@/shared/lib/list-params';
import { Button } from '@/shared/ui/button';
import { Pagination } from '@/shared/ui/pagination';
import { ORDERS_TEXTS } from '../config/texts';
import type { MyOrders } from '../model/useMyOrders';
import { type OrdersListEmpty, OrdersList } from './OrdersList';

type OrdersContentProps = {
  orders: MyOrders;
  empty: OrdersListEmpty;
  onRateOrder: (orderId: number) => void;
};

export function OrdersContent({ orders, empty, onRateOrder }: OrdersContentProps) {
  const { pages, feed, params } = orders;

  if (orders.isDesktop) {
    return (
      <OrdersList
        status={pages.status}
        items={pages.items}
        message={pages.message}
        empty={empty}
        onRetry={pages.retry}
        onRateOrder={onRateOrder}
        footer={
          pages.totalPages > 1 ? (
            <Pagination
              page={params.values.page}
              totalPages={pages.totalPages}
              total={pages.total}
              pageSize={LIST_PAGE_SIZE}
              onChange={(page) => params.update({ page })}
            />
          ) : null
        }
      />
    );
  }

  return (
    <OrdersList
      status={feed.status}
      items={feed.items}
      message={feed.message}
      empty={empty}
      onRetry={feed.retry}
      onRateOrder={onRateOrder}
      footer={
        feed.hasMore ? (
          <div className="flex flex-col items-center gap-2">
            <Button
              variant="secondary"
              fullWidth
              loading={feed.status === LIST_STATUS.LOADING}
              onClick={feed.showMore}
            >
              {ORDERS_TEXTS.SHOW_MORE}
            </Button>
            <span className="text-caption text-fg-secondary tabular-nums">
              {ORDERS_TEXTS.shown(feed.items.length, feed.total)}
            </span>
          </div>
        ) : null
      }
    />
  );
}
