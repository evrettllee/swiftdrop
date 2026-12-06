import { LIST_STATUS } from '@/shared/config';
import { CursorFeedFooter, PageSizeSelect, Pagination } from '@/shared/ui/pagination';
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
  const limit = params.values.limit;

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
          <Pagination
            page={params.values.page}
            totalPages={Math.max(1, pages.totalPages)}
            total={pages.total}
            pageSize={limit}
            onChange={(page) => params.update({ page })}
            start={<PageSizeSelect value={limit} onChange={params.setLimit} />}
          />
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
        <CursorFeedFooter
          shown={feed.items.length}
          total={feed.total}
          pageSize={limit}
          hasMore={feed.hasMore}
          isLoading={feed.status === LIST_STATUS.LOADING}
          showMoreLabel={ORDERS_TEXTS.SHOW_MORE}
          shownText={ORDERS_TEXTS.shown(feed.items.length, feed.total)}
          onPageSizeChange={params.setLimit}
          onShowMore={feed.showMore}
        />
      }
    />
  );
}
