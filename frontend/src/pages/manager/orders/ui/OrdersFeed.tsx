import { LIST_STATUS, type ListPageSize } from '@/shared/config';
import { CursorFeedFooter } from '@/shared/ui/pagination';
import { MANAGER_ORDERS_TEXTS } from '../config/texts';
import type { RowAction } from '../lib/row-actions';
import type { useOrdersFeed } from '../model/useOrdersFeed';
import { OrderCard } from './OrderCard';

type OrdersFeedProps = {
  feed: ReturnType<typeof useOrdersFeed>;
  now: number;
  limit: ListPageSize;
  isAttention: boolean;
  onLimit: (limit: ListPageSize) => void;
  onAction: RowAction;
};

export function OrdersFeed({ feed, now, limit, isAttention, onLimit, onAction }: OrdersFeedProps) {
  const isLoading = feed.status === LIST_STATUS.LOADING;

  return (
    <div className="flex flex-col gap-4" aria-busy={isLoading}>
      <div className="flex flex-col gap-4">
        {feed.items.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            now={now}
            isAttention={isAttention}
            onAction={onAction}
          />
        ))}
      </div>
      {feed.items.length > 0 ? (
        <CursorFeedFooter
          shown={feed.items.length}
          total={feed.total}
          pageSize={limit}
          hasMore={feed.hasMore}
          isLoading={isLoading}
          showMoreLabel={MANAGER_ORDERS_TEXTS.SHOW_MORE}
          shownText={MANAGER_ORDERS_TEXTS.shown(feed.items.length, feed.total)}
          errorMessage={
            feed.status === LIST_STATUS.ERROR ? MANAGER_ORDERS_TEXTS.LIST_FAILED_TITLE : null
          }
          retryLabel={MANAGER_ORDERS_TEXTS.RETRY}
          onPageSizeChange={onLimit}
          onShowMore={feed.showMore}
          onRetry={feed.showMore}
        />
      ) : null}
    </div>
  );
}
