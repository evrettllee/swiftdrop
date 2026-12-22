import { ImageIcon } from '@phosphor-icons/react';
import type { KeyboardEvent } from 'react';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { NEW_TICKET_TEXTS } from '../config/new-ticket';
import type { useFileDrop } from '../model/useFileDrop';

type NewTicketPhotoDropZoneProps = {
  isSending: boolean;
  isDragging: boolean;
  limitsId: string;
  describedBy: string;
  dragHandlers: ReturnType<typeof useFileDrop>['dragHandlers'];
  onOpen: () => void;
};

export function NewTicketPhotoDropZone({
  isSending,
  isDragging,
  limitsId,
  describedBy,
  dragHandlers,
  onOpen,
}: NewTicketPhotoDropZoneProps) {
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!isSending && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      onOpen();
    }
  }

  return (
    <div
      role="button"
      tabIndex={isSending ? -1 : 0}
      aria-disabled={isSending || undefined}
      aria-describedby={describedBy}
      onClick={onOpen}
      onKeyDown={handleKeyDown}
      {...dragHandlers}
      className={joinClassNames(
        'flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-md border border-dashed px-4 py-4 text-center lg:min-h-26',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        COLOR_TRANSITION_CLASS,
        isSending
          ? 'cursor-not-allowed border-border bg-field opacity-60'
          : isDragging
            ? 'cursor-copy border-accent bg-selected'
            : 'cursor-pointer border-border bg-surface hover:border-accent hover:bg-surface-muted',
      )}
    >
      <ImageIcon
        size={ICON_SIZE.LARGE}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className={isDragging ? 'text-accent' : 'text-fg-secondary'}
      />
      <span className="text-small text-fg">
        <span className="hidden lg:inline">
          {NEW_TICKET_TEXTS.DROP_ZONE_PREFIX}
          <span className="font-semibold text-accent">{NEW_TICKET_TEXTS.DROP_ZONE_ACTION}</span>
        </span>
        <span className="font-semibold text-accent lg:hidden">
          {NEW_TICKET_TEXTS.DROP_ZONE_MOBILE}
        </span>
      </span>
      <span id={limitsId} className="text-caption text-fg-secondary">
        {NEW_TICKET_TEXTS.DROP_ZONE_LIMITS}
      </span>
    </div>
  );
}
