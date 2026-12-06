import { LIST_STATUS } from '@/shared/config';
import { CursorFeedFooter, PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { HISTORY_TEXTS } from '../config/texts';
import type { HistoryState } from '../model/useHistory';
import { type HistoryEmpty, HistoryList } from './HistoryList';

type HistoryContentProps = {
  history: HistoryState;
  empty: HistoryEmpty;
};

export function HistoryContent({ history, empty }: HistoryContentProps) {
  const { pages, feed, params } = history;
  const limit = params.values.limit;

  if (history.isDesktop) {
    return (
      <HistoryList
        status={pages.status}
        items={pages.items}
        empty={empty}
        onRetry={pages.retry}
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
    <HistoryList
      status={feed.status}
      items={feed.items}
      empty={empty}
      onRetry={feed.retry}
      footer={
        <CursorFeedFooter
          shown={feed.items.length}
          total={feed.total}
          pageSize={limit}
          hasMore={feed.hasMore}
          isLoading={feed.status === LIST_STATUS.LOADING}
          showMoreLabel={HISTORY_TEXTS.SHOW_MORE}
          shownText={HISTORY_TEXTS.shown(feed.items.length, feed.total)}
          onPageSizeChange={params.setLimit}
          onShowMore={feed.showMore}
        />
      }
    />
  );
}
