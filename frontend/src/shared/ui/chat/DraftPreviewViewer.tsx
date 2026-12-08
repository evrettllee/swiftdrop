import { useMemo } from 'react';
import { ImageViewer, type ImageViewerItem } from '@/shared/ui/image-viewer';
import type { AttachmentDraft } from './attachment-policy';

export type DraftPreviewViewerTexts = {
  title: string;
  closeLabel: string;
  errorText: string;
  openPreviewItem: (index: number, total: number) => string;
};

type DraftPreviewViewerProps = {
  drafts: readonly AttachmentDraft[];
  previewIndex: number | null;
  texts: DraftPreviewViewerTexts;
  onClose: () => void;
};

export function DraftPreviewViewer({
  drafts,
  previewIndex,
  texts,
  onClose,
}: DraftPreviewViewerProps) {
  const items = useMemo<ImageViewerItem[]>(
    () =>
      drafts.map((draft, index) => ({
        src: draft.objectUrl,
        alt: texts.openPreviewItem(index + 1, drafts.length),
      })),
    [drafts, texts],
  );

  return (
    <ImageViewer
      isOpen={previewIndex !== null && items.length > 0}
      src={null}
      items={items}
      initialIndex={previewIndex ?? 0}
      title={texts.title}
      alt={texts.title}
      closeLabel={texts.closeLabel}
      errorText={texts.errorText}
      onClose={onClose}
    />
  );
}
