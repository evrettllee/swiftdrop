import { PlusIcon, XIcon } from '@phosphor-icons/react';
import {
  CHAT_ATTACHMENT_MAX_FILES,
  COLOR_TRANSITION_CLASS,
  ICON_SIZE,
  ICON_WEIGHT,
} from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { Tooltip } from '@/shared/ui/tooltip';
import { CHAT_TEXTS } from '../config/texts';
import type { ChatAttachmentDraft } from '../model/chat-attachment';

type AttachmentPreviewProps = {
  drafts: readonly ChatAttachmentDraft[];
  isSending: boolean;
  canWrite: boolean;
  onAdd: () => void;
  onOpenPreview: (index: number) => void;
  onRemove: (id: string) => void;
};

export function AttachmentPreview({
  drafts,
  isSending,
  canWrite,
  onAdd,
  onOpenPreview,
  onRemove,
}: AttachmentPreviewProps) {
  const showAddTile = drafts.length > 0 && drafts.length < CHAT_ATTACHMENT_MAX_FILES;
  const isAddDisabled = isSending || !canWrite;

  return (
    <div className="flex flex-wrap gap-3 pt-1">
      {drafts.map((draft, index) => (
        <div key={draft.id} className="relative w-fit shrink-0">
          <button
            type="button"
            aria-label={CHAT_TEXTS.openPreviewItem(index + 1, drafts.length)}
            onClick={() => onOpenPreview(index)}
            className="block cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <img
              src={draft.objectUrl}
              alt={CHAT_TEXTS.PREVIEW_ALT}
              className={joinClassNames(
                'size-14 rounded-lg border border-border-elevated bg-field object-cover transition-opacity duration-150',
                isSending ? 'opacity-60' : 'opacity-100',
              )}
            />
          </button>
          <button
            type="button"
            aria-label={CHAT_TEXTS.removePhotoItem(index + 1)}
            disabled={isSending}
            onClick={(event) => {
              event.stopPropagation();
              onRemove(draft.id);
            }}
            className="absolute -top-3.5 -end-3.5 flex size-11 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50"
          >
            <span
              className={`flex size-6 items-center justify-center rounded-full border border-border-elevated bg-surface-elevated text-fg shadow-sm hover:bg-surface-muted ${COLOR_TRANSITION_CLASS}`}
            >
              <XIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
            </span>
          </button>
        </div>
      ))}
      {showAddTile ? (
        <Tooltip content={CHAT_TEXTS.ADD_PHOTO} enabled={!isAddDisabled}>
          <button
            type="button"
            aria-label={CHAT_TEXTS.ADD_PHOTO}
            disabled={isAddDisabled}
            onClick={onAdd}
            className={`flex size-14 shrink-0 items-center justify-center rounded-lg border border-dashed border-border-button bg-surface-muted text-fg-secondary hover:border-fg-secondary hover:bg-selected hover:text-fg active:bg-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50 ${COLOR_TRANSITION_CLASS}`}
          >
            <PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </button>
        </Tooltip>
      ) : null}
    </div>
  );
}
