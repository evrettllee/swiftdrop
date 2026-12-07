import type { AttachmentPolicy } from '@/shared/config';
import {
  detectImageMagicFormat,
  type ImageMagicFormat,
  isAnimatedPngBytes,
  isAnimatedWebpBytes,
  isHeicBytes,
} from '@/shared/lib/forms';

const HEADER_INSPECT_BYTES = 65_536;
const HEIC_EXTENSION_PATTERN = /\.(heic|heif)$/i;
const HEIC_MIME_TYPES = new Set(['image/heic', 'image/heif']);

export type AttachmentValidationTexts = {
  emptyFile: string;
  tooLarge: string;
  tooManyFiles: string;
  combinedTooLarge: string;
  unsupportedFormat: string;
  heic: string;
  animated: string;
};

export type AttachmentValidationResult =
  | { ok: true; format: ImageMagicFormat }
  | { ok: false; error: string };

export type AttachmentDraft = {
  id: string;
  file: File;
  objectUrl: string;
};

let draftSequence = 0;

function isHeicFile(file: File): boolean {
  return HEIC_MIME_TYPES.has(file.type.toLowerCase()) || HEIC_EXTENSION_PATTERN.test(file.name);
}

export async function validateAttachmentFile(
  file: File,
  policy: AttachmentPolicy,
  texts: AttachmentValidationTexts,
): Promise<AttachmentValidationResult> {
  if (file.size === 0) {
    return { ok: false, error: texts.emptyFile };
  }

  if (file.size > policy.maxFileBytes) {
    return { ok: false, error: texts.tooLarge };
  }

  if (isHeicFile(file)) {
    return { ok: false, error: texts.heic };
  }

  const bytes = new Uint8Array(await file.slice(0, HEADER_INSPECT_BYTES).arrayBuffer());

  if (isHeicBytes(bytes)) {
    return { ok: false, error: texts.heic };
  }

  const format = detectImageMagicFormat(bytes);
  const mimeAllowed = file.type === '' || policy.allowedMimeTypes.includes(file.type);

  if (format === null || !mimeAllowed) {
    return { ok: false, error: texts.unsupportedFormat };
  }

  if (
    (format === 'png' && isAnimatedPngBytes(bytes)) ||
    (format === 'webp' && isAnimatedWebpBytes(bytes))
  ) {
    return { ok: false, error: texts.animated };
  }

  return { ok: true, format };
}

export async function validateAttachmentBatch(
  existing: readonly AttachmentDraft[],
  incoming: readonly File[],
  policy: AttachmentPolicy,
  texts: AttachmentValidationTexts,
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (existing.length + incoming.length > policy.maxFiles) {
    return { ok: false, error: texts.tooManyFiles };
  }

  let totalBytes = existing.reduce((sum, item) => sum + item.file.size, 0);

  for (const file of incoming) {
    totalBytes += file.size;

    if (totalBytes > policy.maxTotalBytes) {
      return { ok: false, error: texts.combinedTooLarge };
    }

    const result = await validateAttachmentFile(file, policy, texts);

    if (!result.ok) {
      return { ok: false, error: result.error };
    }
  }

  return { ok: true };
}

export function createAttachmentDraft(
  file: File,
  createObjectUrl: (blob: Blob) => string = (blob) => URL.createObjectURL(blob),
): AttachmentDraft {
  draftSequence += 1;

  return {
    id: `draft-${draftSequence}`,
    file,
    objectUrl: createObjectUrl(file),
  };
}

export function revokeAttachmentDraft(
  draft: AttachmentDraft | null,
  revokeObjectUrl: (url: string) => void = (url) => URL.revokeObjectURL(url),
): void {
  if (draft !== null) {
    revokeObjectUrl(draft.objectUrl);
  }
}

export function revokeAttachmentDrafts(
  drafts: readonly AttachmentDraft[],
  revokeObjectUrl: (url: string) => void = (url) => URL.revokeObjectURL(url),
): void {
  for (const draft of drafts) {
    revokeObjectUrl(draft.objectUrl);
  }
}

export function isValidAttachmentSubmission(content: string, attachmentCount: number): boolean {
  return content.trim().length > 0 || attachmentCount > 0;
}
