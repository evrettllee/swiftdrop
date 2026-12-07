import { CHAT_ATTACHMENT_MAX_FILES } from '@/shared/config';
import {
  type AttachmentDraft,
  ChatAttachmentPreview,
  type ChatAttachmentPreviewTexts,
} from '@/shared/ui/chat';
import { CHAT_TEXTS } from '../config/texts';

const ORDER_CHAT_PREVIEW_TEXTS: ChatAttachmentPreviewTexts = {
  previewAlt: CHAT_TEXTS.PREVIEW_ALT,
  addPhoto: CHAT_TEXTS.ADD_PHOTO,
  openPreviewItem: CHAT_TEXTS.openPreviewItem,
  removePhotoItem: CHAT_TEXTS.removePhotoItem,
};

type AttachmentPreviewProps = {
  drafts: readonly AttachmentDraft[];
  isSending: boolean;
  canWrite: boolean;
  onAdd: () => void;
  onOpenPreview: (index: number) => void;
  onRemove: (id: string) => void;
};

export function AttachmentPreview(props: AttachmentPreviewProps) {
  return (
    <ChatAttachmentPreview
      {...props}
      maxFiles={CHAT_ATTACHMENT_MAX_FILES}
      texts={ORDER_CHAT_PREVIEW_TEXTS}
    />
  );
}
