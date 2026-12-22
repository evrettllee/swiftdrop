import { type ChangeEvent, useId, useRef, useState } from 'react';
import { SUPPORT_PREVIEW_TEXTS, SUPPORT_PREVIEW_VIEWER_TEXTS } from '@/features/support-thread';
import { CHAT_ATTACHMENT_INPUT_ACCEPT, COLOR_TRANSITION_CLASS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { SUPPORT_ATTACHMENT_MAX_FILES } from '@/shared/support-api';
import { type AttachmentDraft, ChatAttachmentPreview, DraftPreviewViewer } from '@/shared/ui/chat';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { NEW_TICKET_TEXTS } from '../config/new-ticket';
import { useFileDrop } from '../model/useFileDrop';
import { NewTicketPhotoDropZone } from './NewTicketPhotoDropZone';

type NewTicketPhotosFieldProps = {
  drafts: readonly AttachmentDraft[];
  attachError: string | null;
  isSending: boolean;
  onSelectFiles: (files: readonly File[]) => void;
  onRemove: (id: string) => void;
};

export function NewTicketPhotosField({
  drafts,
  attachError,
  isSending,
  onSelectFiles,
  onRemove,
}: NewTicketPhotosFieldProps) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const limitsId = useId();
  const errorId = useId();
  const { isDragging, dragHandlers } = useFileDrop(isSending, onSelectFiles);
  const openPicker = () => {
    if (!isSending) fileInputRef.current?.click();
  };

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    onSelectFiles(files);
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <span className="text-small font-semibold text-fg">{NEW_TICKET_TEXTS.PHOTOS}</span>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={CHAT_ATTACHMENT_INPUT_ACCEPT}
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
      />
      {drafts.length === 0 ? (
        <NewTicketPhotoDropZone
          isSending={isSending}
          isDragging={isDragging}
          limitsId={limitsId}
          describedBy={attachError === null ? limitsId : `${limitsId} ${errorId}`}
          dragHandlers={dragHandlers}
          onOpen={openPicker}
        />
      ) : (
        <div
          {...dragHandlers}
          className={joinClassNames(
            '-m-1 rounded-md border border-dashed p-1',
            COLOR_TRANSITION_CLASS,
            isDragging ? 'border-accent bg-selected' : 'border-transparent',
          )}
        >
          <ChatAttachmentPreview
            drafts={drafts}
            maxFiles={SUPPORT_ATTACHMENT_MAX_FILES}
            isSending={isSending}
            canWrite={!isSending}
            texts={SUPPORT_PREVIEW_TEXTS}
            size="form"
            onAdd={openPicker}
            onOpenPreview={setPreviewIndex}
            onRemove={onRemove}
          />
        </div>
      )}
      {attachError === null ? null : (
        <div id={errorId}>
          <InlineAlert variant="error" title={attachError} />
        </div>
      )}
      <DraftPreviewViewer
        drafts={drafts}
        previewIndex={previewIndex}
        texts={SUPPORT_PREVIEW_VIEWER_TEXTS}
        onClose={() => setPreviewIndex(null)}
      />
    </div>
  );
}
