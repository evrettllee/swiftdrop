import { PlusIcon, XIcon } from '@phosphor-icons/react';
import { COLOR_TRANSITION_CLASS, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { Tooltip } from '@/shared/ui/tooltip';
import type { AttachmentDraft } from './attachment-policy';

export type ChatAttachmentPreviewTexts = {
  previewAlt: string;
  addPhoto: string;
  openPreviewItem: (index: number, total: number) => string;
  removePhotoItem: (index: number) => string;
};

export type ChatAttachmentPreviewSize = 'compact' | 'form';

const PREVIEW_SIZE_CLASS: Record<ChatAttachmentPreviewSize, string> = {
  compact: 'size-14',
  form: 'size-20 lg:size-24',
};

type ChatAttachmentPreviewProps = {
  drafts: readonly AttachmentDraft[];
  maxFiles: number;
  isSending: boolean;
  canWrite: boolean;
  texts: ChatAttachmentPreviewTexts;
  size?: ChatAttachmentPreviewSize;
  onAdd: () => void;
  onOpenPreview: (index: number) => void;
  onRemove: (id: string) => void;
};

export function ChatAttachmentPreview({
  drafts,
  maxFiles,
  isSending,
  canWrite,
  texts,
  size = 'compact',
  onAdd,
  onOpenPreview,
  onRemove,
}: ChatAttachmentPreviewProps) {
  const showAddTile = drafts.length > 0 && drafts.length < maxFiles;
  const isAddDisabled = isSending || !canWrite;
  const tileSizeClass = PREVIEW_SIZE_CLASS[size];

  return (
    <div className="flex flex-wrap gap-3 pt-1">
      {drafts.map((draft, index) => (
        <div key={draft.id} className="relative w-fit shrink-0">
          <button
            type="button"
            aria-label={texts.openPreviewItem(index + 1, drafts.length)}
            onClick={() => onOpenPreview(index)}
            className="block cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <img
              src={draft.objectUrl}
              alt={texts.previewAlt}
              className={joinClassNames(
                'rounded-lg border border-border-elevated bg-field object-cover transition-opacity duration-150',
                tileSizeClass,
                isSending ? 'opacity-60' : 'opacity-100',
              )}
            />
          </button>
          <button
            type="button"
            aria-label={texts.removePhotoItem(index + 1)}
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
        <Tooltip content={texts.addPhoto} enabled={!isAddDisabled}>
          <button
            type="button"
            aria-label={texts.addPhoto}
            disabled={isAddDisabled}
            onClick={onAdd}
            className={joinClassNames(
              'flex shrink-0 items-center justify-center rounded-lg border border-dashed border-border-button bg-surface-muted text-fg-secondary hover:border-fg-secondary hover:bg-selected hover:text-fg active:bg-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50',
              tileSizeClass,
              COLOR_TRANSITION_CLASS,
            )}
          >
            <PlusIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </button>
        </Tooltip>
      ) : null}
    </div>
  );
}
