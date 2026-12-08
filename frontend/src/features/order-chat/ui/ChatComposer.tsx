import { type ChangeEvent, useRef, useState } from 'react';
import { CHAT_ATTACHMENT_INPUT_ACCEPT } from '@/shared/config';
import {
  AttachPhotoButton,
  ChatComposerField,
  DraftPreviewViewer,
  type DraftPreviewViewerTexts,
} from '@/shared/ui/chat';
import { CHAT_TEXTS } from '../config/texts';
import { isValidChatSubmission } from '../model/chat-attachment';
import { useAttachmentDraft } from '../model/useAttachmentDraft';
import { AttachmentPreview } from './AttachmentPreview';
import { useChat } from './chat-context';

type ChatComposerProps = { label: string; autoFocus?: boolean };

const PREVIEW_VIEWER_TEXTS: DraftPreviewViewerTexts = {
  title: CHAT_TEXTS.PREVIEW_ALT,
  closeLabel: CHAT_TEXTS.CLOSE_VIEW,
  errorText: CHAT_TEXTS.PHOTO_LOAD_ERROR,
  openPreviewItem: CHAT_TEXTS.openPreviewItem,
};

export function ChatComposer({ label, autoFocus = false }: ChatComposerProps) {
  const { orderId, canSend, send, isSending, sendError, clearSendError } = useChat();
  const draftState = useAttachmentDraft(orderId);
  const { text, drafts, attachError } = draftState;
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const openPicker = () => fileInputRef.current?.click();

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    clearSendError();
    void draftState.selectFiles(files);
  }

  async function handleSubmit(): Promise<void> {
    const files = drafts.map((draft) => draft.file);
    if (await send(text, files)) {
      setPreviewIndex(null);
      draftState.clearAfterSend(orderId);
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
        leading={
          <AttachPhotoButton
            label={CHAT_TEXTS.ATTACH_PHOTO}
            hint={CHAT_TEXTS.ATTACH_HINT}
            disabled={isSending || !canSend}
            onClick={openPicker}
          />
        }
        preview={
          drafts.length === 0 ? null : (
            <AttachmentPreview
              drafts={drafts}
              isSending={isSending}
              canWrite={canSend}
              onAdd={openPicker}
              onOpenPreview={setPreviewIndex}
              onRemove={(id) => {
                clearSendError();
                draftState.removeAttachment(id);
              }}
            />
          )
        }
        onChange={(nextText) => {
          clearSendError();
          draftState.setText(nextText);
        }}
        onSubmit={() => void handleSubmit()}
      />
      <DraftPreviewViewer
        drafts={drafts}
        previewIndex={previewIndex}
        texts={PREVIEW_VIEWER_TEXTS}
        onClose={() => setPreviewIndex(null)}
      />
    </>
  );
}
