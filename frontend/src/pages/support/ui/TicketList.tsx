import type { ReactNode } from 'react';
import type { ListPageSize } from '@/shared/config';
import { useMinuteNow } from '@/shared/lib/clock';
import type { SupportTicketStatus } from '@/shared/staff-api';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { CursorFeedFooter } from '@/shared/ui/pagination';
import { Spinner } from '@/shared/ui/spinner';
import { SUPPORT_TEXTS } from '../config/texts';
import type { MyTickets } from '../model/useMyTickets';
import { SupportEmptyState } from './SupportEmptyState';
import { TicketCard } from './TicketCard';

type TicketListProps = {
  status: SupportTicketStatus;
  tickets: MyTickets;
  pageSize: ListPageSize;
  onPageSizeChange: (size: ListPageSize) => void;
  supportPath: string;
  newButton: ReactNode;
};

export function TicketList({
  status,
  tickets,
  pageSize,
  onPageSizeChange,
  supportPath,
  newButton,
}: TicketListProps) {
  const now = new Date(useMinuteNow());
  const { first, items, more } = tickets;

  if (first.data === null && first.message !== null) {
    return (
      <div className="flex flex-col items-start gap-3">
        <InlineAlert variant="error" title={first.message} />
        <Button variant="secondary" onClick={first.reload}>
          {SUPPORT_TEXTS.RETRY}
        </Button>
      </div>
    );
  }

  if (first.data === null) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }

  const footer = (
    <CursorFeedFooter
      shown={items.length}
      total={tickets.counts[status]}
      pageSize={pageSize}
      hasMore={more.hasMore}
      isLoading={more.isLoading}
      showMoreLabel={SUPPORT_TEXTS.SHOW_MORE}
      errorMessage={more.isFailed ? SUPPORT_TEXTS.LOAD_FAILED : null}
      retryLabel={SUPPORT_TEXTS.RETRY}
      onPageSizeChange={onPageSizeChange}
      onShowMore={more.loadMore}
      onRetry={more.loadMore}
    />
  );

  if (items.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <SupportEmptyState status={status} action={newButton} />
        {footer}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ul aria-label={SUPPORT_TEXTS.LIST} className="flex flex-col gap-4">
        {items.map((ticket) => (
          <li key={ticket.id}>
            <TicketCard ticket={ticket} supportPath={supportPath} now={now} />
          </li>
        ))}
      </ul>
      {footer}
    </div>
  );
}
