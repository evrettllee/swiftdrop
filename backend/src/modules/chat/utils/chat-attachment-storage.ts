import { NotFoundException, PayloadTooLargeException, ServiceUnavailableException } from '@nestjs/common';
import { Readable } from 'node:stream';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { STORAGE_MIME_EXTENSION } from '@/integrations/storage/constants/storage.constants';
import {
  StorageError,
  StorageObjectNotFoundError,
} from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import type { StoredObjectMetadata } from '@/integrations/storage/types/storage.types';
import {
  CHAT_ATTACHMENT_CLEANUP_REASONS,
  CHAT_ATTACHMENT_DEFAULT_EXTENSION,
  CHAT_ATTACHMENT_MAX_TOTAL_BYTES,
  CHAT_ATTACHMENT_STORAGE_PREFIX,
  CHAT_ERROR_MESSAGES,
  CHAT_IMAGE_ALLOWED_MIME_TYPES,
  CHAT_IMAGE_MAX_BYTES,
  CHAT_VALIDATION_MESSAGES,
} from '../constants/chat.constants';
import type { ChatImageService } from '../services/chat-image.service';
import type { UploadedChatAttachment } from '../types/chat.types';

function resolveExtension(contentType: string): string {
  const map: Record<string, string> = STORAGE_MIME_EXTENSION;

  return map[contentType] ?? CHAT_ATTACHMENT_DEFAULT_EXTENSION;
}

export function clearMulterBuffers(files: readonly Express.Multer.File[]): void {
  for (const file of files) {
    if (file.buffer.byteLength > 0) {
      file.buffer = Buffer.alloc(0);
    }
  }
}

export async function uploadNormalizedChatImage(
  storage: StorageService,
  buffer: Buffer,
): Promise<StoredObjectMetadata> {
  try {
    return await storage.uploadStream({
      stream: Readable.from([buffer]),
      policy: {
        prefix: CHAT_ATTACHMENT_STORAGE_PREFIX,
        allowedMimeTypes: CHAT_IMAGE_ALLOWED_MIME_TYPES,
        maxBytes: CHAT_IMAGE_MAX_BYTES,
      },
    });
  } catch (error) {
    if (error instanceof StorageError) {
      throw new ServiceUnavailableException(CHAT_ERROR_MESSAGES.STORAGE_UNAVAILABLE);
    }

    throw error;
  }
}

export async function cleanupChatAttachments(
  storage: StorageService,
  uploaded: readonly UploadedChatAttachment[],
  reason: string,
): Promise<void> {
  if (uploaded.length === 0) {
    return;
  }

  await Promise.all(uploaded.map((item) => storage.deleteObjectSafely(item.objectKey, reason)));
}

export async function uploadChatAttachmentBatch(
  storage: StorageService,
  images: ChatImageService,
  files: readonly Express.Multer.File[],
): Promise<UploadedChatAttachment[]> {
  const uploaded: UploadedChatAttachment[] = [];
  let totalOutputBytes = 0;

  try {
    for (const [position, file] of files.entries()) {
      const normalized = await images.processOne(file);
      totalOutputBytes += normalized.sizeBytes;

      if (totalOutputBytes > CHAT_ATTACHMENT_MAX_TOTAL_BYTES) {
        throw new PayloadTooLargeException(CHAT_VALIDATION_MESSAGES.COMBINED_TOO_LARGE);
      }

      const stored = await uploadNormalizedChatImage(storage, normalized.buffer);
      uploaded.push({
        position,
        objectKey: stored.key,
        mimeType: normalized.mimeType,
        sizeBytes: stored.sizeBytes,
        width: normalized.width,
        height: normalized.height,
      });
    }

    return uploaded;
  } catch (error) {
    await cleanupChatAttachments(storage, uploaded, CHAT_ATTACHMENT_CLEANUP_REASONS.UPLOAD_FAILED);
    throw error;
  }
}

export async function streamChatAttachmentObject(
  storage: StorageService,
  objectKey: string,
  baseFilename: string,
): Promise<PrivateImageStream> {
  try {
    const object = await storage.getObjectStream(objectKey);

    return {
      stream: object.stream,
      contentType: object.contentType,
      sizeBytes: object.sizeBytes,
      filename: `${baseFilename}.${resolveExtension(object.contentType)}`,
    };
  } catch (error) {
    if (error instanceof StorageObjectNotFoundError) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ATTACHMENT_NOT_FOUND);
    }

    throw new ServiceUnavailableException(CHAT_ERROR_MESSAGES.STORAGE_UNAVAILABLE);
  }
}