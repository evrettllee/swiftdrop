import { ChatsCircleIcon } from '@phosphor-icons/react';
import type { KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react';
import type { SupportTicket } from '@/shared/support-api';
import { EmptyState } from '@/shared/ui/empty-state';
import { MANAGER_SUPPORT_TEXTS as TEXTS } from '../config/texts';
import { TicketDialog } from './TicketDialog';

type SeparatorProps = {
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onDoubleClick: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
};

type SupportLayoutProps = {
  isDesktop: boolean;
  leftPane: ReactNode;
  ticketId: number | null;
  isQueueEmpty: boolean;
  splitContainerRef: Ref<HTMLDivElement>;
  splitWidth: number;
  minSplitWidth: number;
  maxSplitWidth: number;
  separatorProps: SeparatorProps;
  onTicketClosed: (ticketId: number) => void;
  onTicketSynced: (ticket: SupportTicket) => void;
  onBack: () => void;
};

function EmptyConversation({ isQueueEmpty }: { isQueueEmpty: boolean }) {
  return (
    <div className="grid h-full min-h-80 place-items-center bg-surface p-6">
      {isQueueEmpty ? (
        <p className="text-body text-fg-secondary">{TEXTS.EMPTY_QUEUE_DIALOG}</p>
      ) : (
        <EmptyState icon={ChatsCircleIcon} title={TEXTS.SELECT_TITLE} text={TEXTS.SELECT_TEXT} />
      )}
    </div>
  );
}

export function SupportLayout({
  isDesktop,
  leftPane,
  ticketId,
  isQueueEmpty,
  splitContainerRef,
  splitWidth,
  minSplitWidth,
  maxSplitWidth,
  separatorProps,
  onTicketClosed,
  onTicketSynced,
  onBack,
}: SupportLayoutProps) {
  const dialog =
    ticketId === null ? null : (
      <TicketDialog
        key={ticketId}
        ticketId={ticketId}
        isDesktop={isDesktop}
        onTicketClosed={onTicketClosed}
        onTicketSynced={onTicketSynced}
        onBack={onBack}
      />
    );

  if (!isDesktop) {
    return (
      <>
        <div className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
          {leftPane}
        </div>
        {dialog}
      </>
    );
  }

  return (
    <div
      ref={splitContainerRef}
      className="flex min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-surface shadow-md"
    >
      <div
        style={{ width: splitWidth }}
        className="flex h-full min-h-0 shrink-0 flex-col bg-surface"
      >
        {leftPane}
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={TEXTS.RESIZER_LABEL}
        aria-valuemin={minSplitWidth}
        aria-valuemax={maxSplitWidth}
        aria-valuenow={splitWidth}
        tabIndex={0}
        title={TEXTS.RESIZER_HINT}
        {...separatorProps}
        className="group relative flex w-px shrink-0 cursor-col-resize touch-none items-center justify-center bg-border select-none focus-visible:outline-none"
      >
        <span aria-hidden="true" className="absolute inset-y-0 -inset-x-1.5" />
        <span
          aria-hidden="true"
          className="relative z-10 h-10 w-1 rounded-full bg-border-elevated opacity-0 transition-opacity group-hover:bg-accent group-hover:opacity-100 group-focus-visible:bg-accent group-focus-visible:opacity-100"
        />
      </div>
      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-surface">
        {dialog ?? <EmptyConversation isQueueEmpty={isQueueEmpty} />}
      </div>
    </div>
  );
}
