import { ChatsCircleIcon, MagnifyingGlassIcon } from '@phosphor-icons/react';
import type { ListPageSize } from '@/shared/config';
import type { Loaded } from '@/shared/lib/async';
import { useMinuteNow } from '@/shared/lib/clock';
import type { SupportTicketsPage } from '@/shared/support-api';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { PageSizeSelect, Pagination } from '@/shared/ui/pagination';
import { Spinner } from '@/shared/ui/spinner';
import { MANAGER_SUPPORT_TEXTS as TEXTS } from '../config/texts';
import type { QueueEmpty } from '../lib/queue-empty';
import { TicketRow } from './TicketRow';

type TicketQueueProps = {
  list: Loaded<SupportTicketsPage>;
  page: number;
  limit: ListPageSize;
  empty: QueueEmpty;
  isFiltered: boolean;
  selectedId: number | null;
  onSelect: (ticketId: number) => void;
  onPage: (page: number) => void;
  onLimit: (limit: ListPageSize) => void;
};

export function TicketQueue({
  list,
  page,
  limit,
  empty,
  isFiltered,
  selectedId,
  onSelect,
  onPage,
  onLimit,
}: TicketQueueProps) {
  const now = new Date(useMinuteNow());
  const data = list.data;

  if (data === null) {
    return list.message === null ? (
      <div className="grid flex-1 place-items-center bg-field py-24 dark:bg-page">
        <Spinner />
      </div>
    ) : (
      <div className="flex flex-1 flex-col items-start gap-3 bg-field p-4 dark:bg-page">
        <InlineAlert variant="error" title={list.message} />
        <Button variant="secondary" onClick={list.reload}>
          {TEXTS.RETRY}
        </Button>
      </div>
    );
  }

  if (data.items.length === 0) {
    return (
      <div className="grid flex-1 place-items-center bg-field p-4 dark:bg-page">
        <EmptyState
          icon={isFiltered ? MagnifyingGlassIcon : ChatsCircleIcon}
          title={empty.title}
          text={empty.text}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <ul
        aria-label={TEXTS.LIST}
        className="flex flex-col gap-2 bg-field p-2.5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto dark:bg-page"
      >
        {data.items.map((ticket) => (
          <TicketRow
            key={ticket.id}
            ticket={ticket}
            isSelected={ticket.id === selectedId}
            now={now}
            onSelect={onSelect}
          />
        ))}
      </ul>
      {data.total > 0 ? (
        <div className="shrink-0 border-t border-border bg-surface px-3 py-2">
          <Pagination
            page={page}
            totalPages={Math.max(1, Math.ceil(data.total / limit))}
            total={data.total}
            pageSize={limit}
            onChange={onPage}
            start={<PageSizeSelect value={limit} onChange={onLimit} />}
          />
        </div>
      ) : null}
    </div>
  );
}
