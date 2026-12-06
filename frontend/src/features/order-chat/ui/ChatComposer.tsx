import { ImageIcon } from '@phosphor-icons/react';
import { type ChangeEvent, useMemo, useRef, useState } from 'react';
import { CHAT_ATTACHMENT_INPUT_ACCEPT, ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { ChatComposerField } from '@/shared/ui/chat';
import { IconButton } from '@/shared/ui/icon-button';
import { ImageViewer, type ImageViewerItem } from '@/shared/ui/image-viewer';
import { Tooltip } from '@/shared/ui/tooltip';
import { CHAT_TEXTS } from '../config/texts';
import { type ChatAttachmentDraft, isValidChatSubmission } from '../model/chat-attachment';
import { useAttachmentDraft } from '../model/useAttachmentDraft';
import { AttachmentPreview } from './AttachmentPreview';
import { useChat } from './chat-context';

type ChatComposerProps = { label: string; autoFocus?: boolean };

function AttachPhotoButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Tooltip content={CHAT_TEXTS.ATTACH_HINT}>
      <IconButton
        aria-label={CHAT_TEXTS.ATTACH_PHOTO}
        disabled={disabled}
        onClick={onClick}
        className="shrink-0 text-fg-secondary hover:text-fg"
      >
        <ImageIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
      </IconButton>
    </Tooltip>
  );
}

function DraftPreviewViewer({
  drafts,
  previewIndex,
  onClose,
}: {
  drafts: readonly ChatAttachmentDraft[];
  previewIndex: number | null;
  onClose: () => void;
}) {
  const items = useMemo<ImageViewerItem[]>(
    () =>
      drafts.map((d, i) => ({
        src: d.objectUrl,
        alt: CHAT_TEXTS.openPreviewItem(i + 1, drafts.length),
      })),
    [drafts],
  );

  return (
    <ImageViewer
      isOpen={previewIndex !== null && items.length > 0}
      src={null}
      items={items}
      initialIndex={previewIndex ?? 0}
      title={CHAT_TEXTS.PREVIEW_ALT}
      alt={CHAT_TEXTS.PREVIEW_ALT}
      closeLabel={CHAT_TEXTS.CLOSE_VIEW}
      errorText={CHAT_TEXTS.PHOTO_LOAD_ERROR}
      onClose={onClose}
    />
  );
}

export function ChatComposer({ label, autoFocus = false }: ChatComposerProps) {
  const { orderId, canSend, send, isSending, sendError, clearSendError } = useChat();
  const { text, drafts, attachError, setText, selectFiles, removeAttachment, clearAfterSend } =
    useAttachmentDraft(orderId);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function openFilePicker(): void {
    fileInputRef.current?.click();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    clearSendError();
    void selectFiles(files);
  }

  async function handleSubmit(): Promise<void> {
    const targetOrderId = orderId;
    if (
      await send(
        text,
        drafts.map((draft) => draft.file),
      )
    ) {
      setPreviewIndex(null);
      clearAfterSend(targetOrderId);
    }
  }

  return (
    <>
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
      <ChatComposerField
        label={label}
        placeholder={CHAT_TEXTS.PLACEHOLDER}
        value={text}
        isSending={isSending}
        error={attachError ?? sendError}
        autoFocus={autoFocus}
        canSubmit={isValidChatSubmission(text, drafts.length)}
        leading={<AttachPhotoButton disabled={isSending || !canSend} onClick={openFilePicker} />}
        preview={
          drafts.length === 0 ? null : (
            <AttachmentPreview
              drafts={drafts}
              isSending={isSending}
              canWrite={canSend}
              onAdd={openFilePicker}
              onOpenPreview={setPreviewIndex}
              onRemove={(id) => {
                clearSendError();
                removeAttachment(id);
              }}
            />
          )
        }
        onChange={(nextText) => {
          clearSendError();
          setText(nextText);
        }}
        onSubmit={() => void handleSubmit()}
      />
      <DraftPreviewViewer
        drafts={drafts}
        previewIndex={previewIndex}
        onClose={() => setPreviewIndex(null)}
      />
    </>
  );
}
