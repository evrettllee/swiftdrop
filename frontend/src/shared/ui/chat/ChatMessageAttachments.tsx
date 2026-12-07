import { joinClassNames } from '@/shared/lib/class-names';
import type { ImageViewerItem } from '@/shared/ui/image-viewer';
import { ChatAttachmentImage } from './ChatAttachmentImage';

const THREE_COL_MIN = 3;
const GRID_PAIR_MAX = 4;

export type ChatViewerSelection = {
  items: readonly ImageViewerItem[];
  index: number;
};

export type ChatMessageAttachmentsTexts = {
  photoAlt: string;
  openPhoto: string;
  loadError: string;
  retryPhoto: string;
  openPhotoItem: (index: number, total: number) => string;
};

type ChatMessageAttachmentsProps = {
  photos: readonly ImageViewerItem[];
  texts: ChatMessageAttachmentsTexts;
  onOpen: (selection: ChatViewerSelection) => void;
};

export function ChatMessageAttachments({
  photos,
  texts,
  onOpen,
}: ChatMessageAttachmentsProps) {
  if (photos.length === 0) {
    return null;
  }

  if (photos.length === 1) {
    return (
      <ChatAttachmentImage
        src={photos[0].src}
        alt={photos[0].alt ?? texts.photoAlt}
        openLabel={texts.openPhoto}
        errorText={texts.loadError}
        retryLabel={texts.retryPhoto}
        variant="single"
        onOpen={() => onOpen({ items: photos, index: 0 })}
      />
    );
  }

  const useThreeCols = photos.length === THREE_COL_MIN || photos.length > GRID_PAIR_MAX;

  return (
    <div
      className={joinClassNames(
        'my-1.5 grid w-64 max-w-full gap-2 lg:w-80',
        useThreeCols ? 'grid-cols-3' : 'grid-cols-2',
      )}
    >
      {photos.map((photo, index) => (
        <ChatAttachmentImage
          key={photo.src}
          src={photo.src}
          alt={photo.alt ?? texts.photoAlt}
          openLabel={texts.openPhotoItem(index + 1, photos.length)}
          errorText={texts.loadError}
          retryLabel={texts.retryPhoto}
          variant="grid"
          onOpen={() => onOpen({ items: photos, index })}
        />
      ))}
    </div>
  );
}
