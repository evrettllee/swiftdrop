import type { ChatMessage } from '@/shared/api';
import {
  ChatMessageAttachments,
  type ChatMessageAttachmentsTexts,
  type ChatViewerSelection,
} from '@/shared/ui/chat';
import type { ImageViewerItem } from '@/shared/ui/image-viewer';
import { CHAT_TEXTS } from '../config/texts';

export type ViewerSelection = ChatViewerSelection;

const ORDER_CHAT_MEDIA_TEXTS: ChatMessageAttachmentsTexts = {
  photoAlt: CHAT_TEXTS.PHOTO_ALT,
  openPhoto: CHAT_TEXTS.OPEN_PHOTO,
  loadError: CHAT_TEXTS.PHOTO_LOAD_ERROR,
  retryPhoto: CHAT_TEXTS.RETRY_PHOTO,
  openPhotoItem: CHAT_TEXTS.openPhotoItem,
};

function resolveMessagePhotos(message: ChatMessage): ImageViewerItem[] {
  if (message.attachments.length > 0) {
    return message.attachments.map((item) => ({
      src: item.url,
      alt: CHAT_TEXTS.PHOTO_ALT,
    }));
  }

  return message.attachmentUrl === null
    ? []
    : [{ src: message.attachmentUrl, alt: CHAT_TEXTS.PHOTO_ALT }];
}

export function renderMessageAttachments(
  message: ChatMessage,
  onOpen: (selection: ViewerSelection) => void,
) {
  const photos = resolveMessagePhotos(message);

  return photos.length === 0 ? undefined : (
    <ChatMessageAttachments photos={photos} texts={ORDER_CHAT_MEDIA_TEXTS} onOpen={onOpen} />
  );
}
