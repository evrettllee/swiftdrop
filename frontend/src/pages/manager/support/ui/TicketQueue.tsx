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

function QueueBody({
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
      <div className="grid flex-1 place-items-center py-24">
        <Spinner />
      </div>
    ) : (
      <div className="flex flex-col items-start gap-3 p-2">
        <InlineAlert variant="error" title={list.message} />
        <Button variant="secondary" onClick={list.reload}>
          {TEXTS.RETRY}
        </Button>
      </div>
    );
  }

  const paginationBar = (
    <div className="mt-auto border-t border-border px-2 pt-3">
      <Pagination
        page={data.total === 0 ? 1 : page}
        totalPages={Math.max(1, Math.ceil(data.total / limit))}
        total={data.total}
        pageSize={limit}
        onChange={onPage}
        start={<PageSizeSelect value={limit} onChange={onLimit} />}
      />
    </div>
  );

  if (data.items.length === 0) {
    return (
      <>
        <EmptyState
          icon={isFiltered ? MagnifyingGlassIcon : ChatsCircleIcon}
          title={empty.title}
          text={empty.text}
        />
        {paginationBar}
      </>
    );
  }

  return (
    <>
      <ul aria-label={TEXTS.LIST} className="flex flex-col gap-0.5">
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
      {paginationBar}
    </>
  );
}

export function TicketQueue(props: TicketQueueProps) {
  return (
    <div className="flex min-h-0 flex-col overflow-y-auto rounded-lg bg-surface p-2 shadow-md lg:h-160 dark:border dark:border-border">
      <QueueBody {...props} />
    </div>
  );
}
