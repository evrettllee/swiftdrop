import { SUPPORT_ATTACHMENT_POLICY } from '@/shared/support-api';
import {
  type AttachmentValidationTexts,
  type ChatAttachmentPreviewTexts,
  type ChatMessageAttachmentsTexts,
  type DraftPreviewViewerTexts,
  type DraftScopeKey,
  useScopedAttachmentDraft,
} from '@/shared/ui/chat';
import { SUPPORT_ATTACHMENT_TEXTS } from '../config/texts';

export const SUPPORT_VALIDATION_TEXTS: AttachmentValidationTexts = {
  emptyFile: SUPPORT_ATTACHMENT_TEXTS.ERROR_EMPTY_FILE,
  tooLarge: SUPPORT_ATTACHMENT_TEXTS.ERROR_TOO_LARGE,
  tooManyFiles: SUPPORT_ATTACHMENT_TEXTS.ERROR_TOO_MANY_FILES,
  combinedTooLarge: SUPPORT_ATTACHMENT_TEXTS.ERROR_COMBINED_TOO_LARGE,
  unsupportedFormat: SUPPORT_ATTACHMENT_TEXTS.ERROR_UNSUPPORTED_FORMAT,
  heic: SUPPORT_ATTACHMENT_TEXTS.ERROR_HEIC,
  animated: SUPPORT_ATTACHMENT_TEXTS.ERROR_ANIMATED,
};

export const SUPPORT_PREVIEW_TEXTS: ChatAttachmentPreviewTexts = {
  previewAlt: SUPPORT_ATTACHMENT_TEXTS.PREVIEW_ALT,
  addPhoto: SUPPORT_ATTACHMENT_TEXTS.ADD_PHOTO,
  openPreviewItem: SUPPORT_ATTACHMENT_TEXTS.openPreviewItem,
  removePhotoItem: SUPPORT_ATTACHMENT_TEXTS.removePhotoItem,
};

export const SUPPORT_PREVIEW_VIEWER_TEXTS: DraftPreviewViewerTexts = {
  title: SUPPORT_ATTACHMENT_TEXTS.PREVIEW_ALT,
  closeLabel: SUPPORT_ATTACHMENT_TEXTS.CLOSE_VIEW,
  errorText: SUPPORT_ATTACHMENT_TEXTS.PHOTO_LOAD_ERROR,
  openPreviewItem: SUPPORT_ATTACHMENT_TEXTS.openPreviewItem,
};

export const SUPPORT_MEDIA_TEXTS: ChatMessageAttachmentsTexts = {
  photoAlt: SUPPORT_ATTACHMENT_TEXTS.PHOTO_ALT,
  openPhoto: SUPPORT_ATTACHMENT_TEXTS.OPEN_PHOTO,
  loadError: SUPPORT_ATTACHMENT_TEXTS.PHOTO_LOAD_ERROR,
  retryPhoto: SUPPORT_ATTACHMENT_TEXTS.RETRY_PHOTO,
  openPhotoItem: SUPPORT_ATTACHMENT_TEXTS.openPhotoItem,
};

export function useSupportAttachmentDraft(scopeKey: DraftScopeKey) {
  return useScopedAttachmentDraft(scopeKey, SUPPORT_ATTACHMENT_POLICY, SUPPORT_VALIDATION_TEXTS);
}
