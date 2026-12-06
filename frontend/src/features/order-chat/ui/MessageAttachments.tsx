import type { ChatMessage } from '@/shared/api';
import { CHAT_ATTACHMENT_MAX_FILES } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { ChatAttachmentImage } from '@/shared/ui/chat';
import type { ImageViewerItem } from '@/shared/ui/image-viewer';
import { CHAT_TEXTS } from '../config/texts';

const THREE_COL_MIN_COUNT = 3;

export type ViewerSelection = {
  items: readonly ImageViewerItem[];
  index: number;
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

  if (photos.length === 0) {
    return undefined;
  }

  if (photos.length === 1) {
    return (
      <ChatAttachmentImage
        src={photos[0].src}
        alt={CHAT_TEXTS.PHOTO_ALT}
        openLabel={CHAT_TEXTS.OPEN_PHOTO}
        errorText={CHAT_TEXTS.PHOTO_LOAD_ERROR}
        retryLabel={CHAT_TEXTS.RETRY_PHOTO}
        variant="single"
        onOpen={() => onOpen({ items: photos, index: 0 })}
      />
    );
  }

  const useThreeCols =
    photos.length === THREE_COL_MIN_COUNT || photos.length === CHAT_ATTACHMENT_MAX_FILES;

  return (
    <div
      className={joinClassNames(
        'grid w-60 max-w-full gap-1.5 lg:w-72',
        useThreeCols ? 'grid-cols-3' : 'grid-cols-2',
      )}
    >
      {photos.map((photo, index) => (
        <ChatAttachmentImage
          key={photo.src}
          src={photo.src}
          alt={photo.alt ?? CHAT_TEXTS.PHOTO_ALT}
          openLabel={CHAT_TEXTS.openPhotoItem(index + 1, photos.length)}
          errorText={CHAT_TEXTS.PHOTO_LOAD_ERROR}
          retryLabel={CHAT_TEXTS.RETRY_PHOTO}
          variant="grid"
          onOpen={() => onOpen({ items: photos, index })}
        />
      ))}
    </div>
  );
}
