import { ORDER_CHAT_ATTACHMENT_POLICY } from '@/shared/config';
import {
  type AttachmentDraft,
  type AttachmentValidationResult,
  type AttachmentValidationTexts,
  createAttachmentDraft,
  isValidAttachmentSubmission,
  revokeAttachmentDraft,
  revokeAttachmentDrafts,
  validateAttachmentBatch,
  validateAttachmentFile,
} from '@/shared/ui/chat';
import { CHAT_TEXTS } from '../config/texts';

export type ChatAttachmentValidationResult = AttachmentValidationResult;
export type ChatAttachmentDraft = AttachmentDraft;

export const ORDER_CHAT_VALIDATION_TEXTS: AttachmentValidationTexts = {
  emptyFile: CHAT_TEXTS.ERROR_EMPTY_FILE,
  tooLarge: CHAT_TEXTS.ERROR_TOO_LARGE,
  tooManyFiles: CHAT_TEXTS.ERROR_TOO_MANY_FILES,
  combinedTooLarge: CHAT_TEXTS.ERROR_COMBINED_TOO_LARGE,
  unsupportedFormat: CHAT_TEXTS.ERROR_UNSUPPORTED_FORMAT,
  heic: CHAT_TEXTS.ERROR_HEIC,
  animated: CHAT_TEXTS.ERROR_ANIMATED,
};

export function validateChatAttachmentFile(
  file: File,
): Promise<ChatAttachmentValidationResult> {
  return validateAttachmentFile(file, ORDER_CHAT_ATTACHMENT_POLICY, ORDER_CHAT_VALIDATION_TEXTS);
}

export function validateChatAttachmentBatch(
  existing: readonly ChatAttachmentDraft[],
  incoming: readonly File[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  return validateAttachmentBatch(
    existing,
    incoming,
    ORDER_CHAT_ATTACHMENT_POLICY,
    ORDER_CHAT_VALIDATION_TEXTS,
  );
}

export function createChatAttachmentDraft(
  file: File,
  createObjectUrl?: (blob: Blob) => string,
): ChatAttachmentDraft {
  return createAttachmentDraft(file, createObjectUrl);
}

export function revokeChatAttachmentDraft(
  draft: ChatAttachmentDraft | null,
  revokeObjectUrl?: (url: string) => void,
): void {
  revokeAttachmentDraft(draft, revokeObjectUrl);
}

export function revokeChatAttachmentDrafts(
  drafts: readonly ChatAttachmentDraft[],
  revokeObjectUrl?: (url: string) => void,
): void {
  revokeAttachmentDrafts(drafts, revokeObjectUrl);
}

export function isValidChatSubmission(content: string, attachmentCount: number): boolean {
  return isValidAttachmentSubmission(content, attachmentCount);
}
