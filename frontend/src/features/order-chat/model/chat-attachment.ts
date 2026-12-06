import {
  CHAT_ATTACHMENT_ALLOWED_MIME_TYPES,
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_MAX_FILES,
  CHAT_ATTACHMENT_MAX_TOTAL_BYTES,
} from '@/shared/config';
import {
  detectImageMagicFormat,
  type ImageMagicFormat,
  isAnimatedPngBytes,
  isAnimatedWebpBytes,
  isHeicBytes,
} from '@/shared/lib/forms';
import { CHAT_TEXTS } from '../config/texts';

const HEADER_INSPECT_BYTES = 65_536;
const HEIC_EXTENSION_PATTERN = /\.(heic|heif)$/i;
const HEIC_MIME_TYPES = new Set(['image/heic', 'image/heif']);

export type ChatAttachmentValidationResult =
  { ok: true; format: ImageMagicFormat } | { ok: false; error: string };

export type ChatAttachmentDraft = {
  id: string;
  file: File;
  objectUrl: string;
};

let draftSequence = 0;

function isHeicFile(file: File): boolean {
  return HEIC_MIME_TYPES.has(file.type.toLowerCase()) || HEIC_EXTENSION_PATTERN.test(file.name);
}

export async function validateChatAttachmentFile(
  file: File,
): Promise<ChatAttachmentValidationResult> {
  if (file.size === 0) {
    return { ok: false, error: CHAT_TEXTS.ERROR_EMPTY_FILE };
  }

  if (file.size > CHAT_ATTACHMENT_MAX_BYTES) {
    return { ok: false, error: CHAT_TEXTS.ERROR_TOO_LARGE };
  }

  if (isHeicFile(file)) {
    return { ok: false, error: CHAT_TEXTS.ERROR_HEIC };
  }

  const bytes = new Uint8Array(await file.slice(0, HEADER_INSPECT_BYTES).arrayBuffer());

  if (isHeicBytes(bytes)) {
    return { ok: false, error: CHAT_TEXTS.ERROR_HEIC };
  }

  const format = detectImageMagicFormat(bytes);
  const mimeAllowed = file.type === '' || CHAT_ATTACHMENT_ALLOWED_MIME_TYPES.includes(file.type);

  if (format === null || !mimeAllowed) {
    return { ok: false, error: CHAT_TEXTS.ERROR_UNSUPPORTED_FORMAT };
  }

  if (
    (format === 'png' && isAnimatedPngBytes(bytes)) ||
    (format === 'webp' && isAnimatedWebpBytes(bytes))
  ) {
    return { ok: false, error: CHAT_TEXTS.ERROR_ANIMATED };
  }

  return { ok: true, format };
}

export async function validateChatAttachmentBatch(
  existing: readonly ChatAttachmentDraft[],
  incoming: readonly File[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (existing.length + incoming.length > CHAT_ATTACHMENT_MAX_FILES) {
    return { ok: false, error: CHAT_TEXTS.ERROR_TOO_MANY_FILES };
  }

  let totalBytes = existing.reduce((sum, item) => sum + item.file.size, 0);

  for (const file of incoming) {
    totalBytes += file.size;

    if (totalBytes > CHAT_ATTACHMENT_MAX_TOTAL_BYTES) {
      return { ok: false, error: CHAT_TEXTS.ERROR_COMBINED_TOO_LARGE };
    }

    const result = await validateChatAttachmentFile(file);

    if (!result.ok) {
      return { ok: false, error: result.error };
    }
  }

  return { ok: true };
}

export function createChatAttachmentDraft(
  file: File,
  createObjectUrl: (blob: Blob) => string = (blob) => URL.createObjectURL(blob),
): ChatAttachmentDraft {
  draftSequence += 1;

  return {
    id: `draft-${draftSequence}`,
    file,
    objectUrl: createObjectUrl(file),
  };
}

export function revokeChatAttachmentDraft(
  draft: ChatAttachmentDraft | null,
  revokeObjectUrl: (url: string) => void = (url) => URL.revokeObjectURL(url),
): void {
  if (draft !== null) {
    revokeObjectUrl(draft.objectUrl);
  }
}

export function revokeChatAttachmentDrafts(
  drafts: readonly ChatAttachmentDraft[],
  revokeObjectUrl: (url: string) => void = (url) => URL.revokeObjectURL(url),
): void {
  for (const draft of drafts) {
    revokeObjectUrl(draft.objectUrl);
  }
}

export function isValidChatSubmission(content: string, attachmentCount: number): boolean {
  return content.trim().length > 0 || attachmentCount > 0;
}
