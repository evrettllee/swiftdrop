import { ImageIcon } from '@phosphor-icons/react';
import { type ChangeEvent, useRef, useState } from 'react';
import { SUPPORT_PREVIEW_TEXTS, SUPPORT_PREVIEW_VIEWER_TEXTS } from '@/features/support-thread';
import { CHAT_ATTACHMENT_INPUT_ACCEPT, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { SUPPORT_ATTACHMENT_MAX_FILES } from '@/shared/support-api';
import { Button } from '@/shared/ui/button';
import {
  type AttachmentDraft,
  ChatAttachmentPreview,
  DraftPreviewViewer,
} from '@/shared/ui/chat';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Tooltip } from '@/shared/ui/tooltip';
import { NEW_TICKET_TEXTS } from '../config/new-ticket';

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
  const openPicker = () => fileInputRef.current?.click();

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    onSelectFiles(files);
  }

  return (
    <div className="flex flex-col items-start gap-2">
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
        <Tooltip content={NEW_TICKET_TEXTS.ATTACH_HINT} enabled={!isSending}>
          <Button
            type="button"
            variant="secondary"
            icon={<ImageIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />}
            disabled={isSending}
            onClick={openPicker}
          >
            {NEW_TICKET_TEXTS.ATTACH_PHOTO}
          </Button>
        </Tooltip>
      ) : (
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
      )}
      {attachError === null ? null : <InlineAlert variant="error" title={attachError} />}
      <DraftPreviewViewer
        drafts={drafts}
        previewIndex={previewIndex}
        texts={SUPPORT_PREVIEW_VIEWER_TEXTS}
        onClose={() => setPreviewIndex(null)}
      />
    </div>
  );
}
