import { type ChangeEvent, useRef, useState } from 'react';
import { CHAT_ATTACHMENT_INPUT_ACCEPT } from '@/shared/config';
import { SUPPORT_ATTACHMENT_MAX_FILES } from '@/shared/support-api';
import {
  AttachPhotoButton,
  ChatAttachmentPreview,
  ChatComposerField,
  DraftPreviewViewer,
} from '@/shared/ui/chat';
import { SUPPORT_ATTACHMENT_TEXTS } from '../config/texts';
import { SUPPORT_PREVIEW_TEXTS, SUPPORT_PREVIEW_VIEWER_TEXTS } from '../model/support-attachment';
import type { SupportSend } from '../model/useSupportSend';
import { supportSendError } from './SupportSendError';

type SupportComposerProps = {
  send: SupportSend;
  label: string;
  placeholder: string;
  closedText: string;
  canWrite: boolean;
};

export function SupportComposer({
  send,
  label,
  placeholder,
  closedText,
  canWrite,
}: SupportComposerProps) {
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function openFilePicker(): void {
    fileInputRef.current?.click();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    void send.selectFiles(files);
  }

  async function handleSubmit(): Promise<void> {
    if (await send.submitAsync()) {
      setPreviewIndex(null);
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
        placeholder={placeholder}
        value={send.text}
        isSending={send.isSending}
        error={supportSendError(send, closedText)}
        canSubmit={send.canSubmit && canWrite}
        leading={
          <AttachPhotoButton
            label={SUPPORT_ATTACHMENT_TEXTS.ATTACH_PHOTO}
            hint={SUPPORT_ATTACHMENT_TEXTS.ATTACH_HINT}
            disabled={send.isSending || !canWrite}
            onClick={openFilePicker}
          />
        }
        preview={
          send.drafts.length === 0 ? null : (
            <ChatAttachmentPreview
              drafts={send.drafts}
              maxFiles={SUPPORT_ATTACHMENT_MAX_FILES}
              isSending={send.isSending}
              canWrite={canWrite}
              texts={SUPPORT_PREVIEW_TEXTS}
              onAdd={openFilePicker}
              onOpenPreview={setPreviewIndex}
              onRemove={send.removeAttachment}
            />
          )
        }
        onChange={send.setText}
        onSubmit={() => void handleSubmit()}
      />
      <DraftPreviewViewer
        drafts={send.drafts}
        previewIndex={previewIndex}
        texts={SUPPORT_PREVIEW_VIEWER_TEXTS}
        onClose={() => setPreviewIndex(null)}
      />
    </>
  );
}
