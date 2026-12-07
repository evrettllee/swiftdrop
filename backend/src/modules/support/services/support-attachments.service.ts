import {
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Readable } from 'node:stream';
import { findAccessibleTicket, type TicketActor } from '@/common/database/ticket-access';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { MEDIA_ALLOWED_IMAGE_MIME_TYPES } from '@/integrations/media/constants/media.constants';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { clearMulterBuffers } from '@/integrations/media/utils/multer-buffers.util';
import { STORAGE_MIME_EXTENSION } from '@/integrations/storage/constants/storage.constants';
import {
  StorageError,
  StorageObjectNotFoundError,
} from '@/integrations/storage/errors/storage.error';
import { StorageService } from '@/integrations/storage/services/storage.service';
import type { StoredObjectMetadata } from '@/integrations/storage/types/storage.types';
import {
  SUPPORT_ATTACHMENT_CLEANUP_REASONS,
  SUPPORT_ATTACHMENT_DEFAULT_EXTENSION,
  SUPPORT_ATTACHMENT_FILENAME_PREFIX,
  SUPPORT_ATTACHMENT_MAX_FILE_BYTES,
  SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES,
  SUPPORT_ATTACHMENT_MESSAGES,
  SUPPORT_ATTACHMENT_STORAGE_PREFIX,
} from '../constants/support-attachments.constants';
import { SUPPORT_MESSAGES } from '../constants/support.constants';
import type { UploadedSupportAttachment } from '../types/support.types';
import { findSupportAttachmentRecord } from '../utils/support-message-queries';
import { SupportImageService } from './support-image.service';

function resolveExtension(mimeType: string): string {
  const extensions: Record<string, string> = STORAGE_MIME_EXTENSION;

  return extensions[mimeType] ?? SUPPORT_ATTACHMENT_DEFAULT_EXTENSION;
}

@Injectable()
export class SupportAttachmentsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly images: SupportImageService,
    private readonly storage: StorageService,
  ) {}

  inspectFiles(files: readonly Express.Multer.File[]): void {
    this.images.inspectBatch(files);
  }

  async uploadMessageImages(
    files: readonly Express.Multer.File[],
  ): Promise<UploadedSupportAttachment[]> {
    if (files.length === 0) {
      return [];
    }

    const uploaded: UploadedSupportAttachment[] = [];
    let totalOutputBytes = 0;

    try {
      this.images.inspectBatch(files);
      for (let position = 0; position < files.length; position += 1) {
        const normalized = await this.images.processOne(files[position]);
        totalOutputBytes += normalized.sizeBytes;
        if (totalOutputBytes > SUPPORT_ATTACHMENT_MAX_TOTAL_BYTES) {
          throw new PayloadTooLargeException(SUPPORT_ATTACHMENT_MESSAGES.COMBINED_TOO_LARGE);
        }

        const stored = await this.uploadNormalizedImage(normalized.buffer);
        uploaded.push({
          position,
          objectKey: stored.key,
          mimeType: normalized.mimeType,
          sizeBytes: normalized.sizeBytes,
          width: normalized.width,
          height: normalized.height,
        });
      }

      return uploaded;
    } catch (error) {
      await this.cleanupUploaded(uploaded, SUPPORT_ATTACHMENT_CLEANUP_REASONS.UPLOAD_FAILED);
      throw error;
    } finally {
      clearMulterBuffers(files);
    }
  }

  async cleanupUploaded(
    attachments: readonly UploadedSupportAttachment[],
    reason: string,
  ): Promise<void> {
    if (attachments.length === 0) {
      return;
    }

    await Promise.all(
      attachments.map((item) => this.storage.deleteObjectSafely(item.objectKey, reason)),
    );
  }

  async getAttachmentStream(
    actor: TicketActor,
    ticketId: number,
    messageId: number,
    attachmentId: number,
  ): Promise<PrivateImageStream> {
    const ticket = await findAccessibleTicket(this.db, ticketId, actor);

    if (!ticket) {
      throw new NotFoundException(SUPPORT_MESSAGES.TICKET_NOT_FOUND);
    }

    const row = await findSupportAttachmentRecord(this.db, ticketId, messageId, attachmentId);

    if (!row) {
      throw new NotFoundException(SUPPORT_ATTACHMENT_MESSAGES.ATTACHMENT_NOT_FOUND);
    }

    return this.openObjectStream(row.objectKey, row.mimeType, row.sizeBytes, attachmentId);
  }

  private async openObjectStream(
    objectKey: string,
    mimeType: string,
    storedSizeBytes: number,
    attachmentId: number,
  ): Promise<PrivateImageStream> {
    try {
      const object = await this.storage.getObjectStream(objectKey);

      return {
        stream: object.stream,
        contentType: mimeType,
        sizeBytes: object.sizeBytes > 0 ? object.sizeBytes : storedSizeBytes,
        filename: `${SUPPORT_ATTACHMENT_FILENAME_PREFIX}-${attachmentId}.${resolveExtension(mimeType)}`,
      };
    } catch (error) {
      if (error instanceof StorageObjectNotFoundError) {
        throw new NotFoundException(SUPPORT_ATTACHMENT_MESSAGES.ATTACHMENT_NOT_FOUND);
      }

      throw new ServiceUnavailableException(SUPPORT_ATTACHMENT_MESSAGES.STORAGE_UNAVAILABLE);
    }
  }

  private async uploadNormalizedImage(buffer: Buffer): Promise<StoredObjectMetadata> {
    try {
      return await this.storage.uploadStream({
        stream: Readable.from([buffer]),
        policy: {
          prefix: SUPPORT_ATTACHMENT_STORAGE_PREFIX,
          allowedMimeTypes: MEDIA_ALLOWED_IMAGE_MIME_TYPES,
          maxBytes: SUPPORT_ATTACHMENT_MAX_FILE_BYTES,
        },
      });
    } catch (error) {
      if (error instanceof StorageError) {
        throw new ServiceUnavailableException(SUPPORT_ATTACHMENT_MESSAGES.STORAGE_UNAVAILABLE);
      }

      throw error;
    }
  }
}
