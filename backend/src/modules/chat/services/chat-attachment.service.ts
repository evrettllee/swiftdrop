import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { Readable } from 'node:stream';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import {
  orderParticipant,
  type OrderParticipantActor,
  participantActor,
} from '@/common/database/order-participant';
import type { RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { messages } from '@/database/schema';
import { STORAGE_MIME_EXTENSION } from '@/integrations/storage/constants/storage.constants';
import {
  StorageError,
  StorageObjectNotFoundError,
} from '@/integrations/storage/errors/storage.error';
import { StorageService } from '@/integrations/storage/services/storage.service';
import type { StoredObjectMetadata } from '@/integrations/storage/types/storage.types';
import {
  CHAT_ATTACHMENT_DEFAULT_EXTENSION,
  CHAT_ATTACHMENT_FILENAME_PREFIX,
  CHAT_ATTACHMENT_STORAGE_PREFIX,
  CHAT_ERROR_MESSAGES,
  CHAT_IMAGE_ALLOWED_MIME_TYPES,
  CHAT_IMAGE_MAX_BYTES,
  CHAT_VALIDATION_MESSAGES,
} from '../constants/chat.constants';
import { canSendInOrder, sendRefusalMessage } from '../mappers/chat-message.mapper';
import type { ChatAttachmentStream, SentChatMessage } from '../types/chat.types';
import { ChatImageService } from './chat-image.service';
import { ChatSendService } from './chat-send.service';

const ROLLBACK_CLEANUP_REASON = 'chat_message_persist_failed';

function resolveExtension(contentType: string): string {
  const map: Record<string, string> = STORAGE_MIME_EXTENSION;
  return map[contentType] ?? CHAT_ATTACHMENT_DEFAULT_EXTENSION;
}

@Injectable()
export class ChatAttachmentService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly images: ChatImageService,
    private readonly storage: StorageService,
    private readonly chatSend: ChatSendService,
  ) {}

  async sendAttachment(
    user: { role: RoleName; userId: number },
    orderId: number,
    file: Express.Multer.File | undefined,
    content: string | null,
  ): Promise<SentChatMessage> {
    if (!file) {
      throw new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_REQUIRED);
    }

    const actor = await this.verifyWritableParticipant(user, orderId);
    const normalized = await this.images.process(file.buffer);
    file.buffer = Buffer.alloc(0);
    const uploaded = await this.uploadNormalizedImage(normalized.buffer);

    try {
      return await this.chatSend.saveWithAttachment(actor, orderId, content, uploaded.key);
    } catch (error) {
      await this.storage.deleteObjectSafely(uploaded.key, ROLLBACK_CLEANUP_REASON);
      throw error;
    }
  }

  async getAttachmentStream(
    user: { role: RoleName; userId: number },
    orderId: number,
    messageId: number,
  ): Promise<ChatAttachmentStream> {
    const actor = participantActor(user.role, user.userId);
    const participant = actor && (await orderParticipant(this.db, orderId, actor));

    if (!participant) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    const [row] = await this.db
      .select({
        messageId: messages.messageId,
        attachmentUrl: messages.attachmentUrl,
      })
      .from(messages)
      .where(and(eq(messages.messageId, messageId), eq(messages.orderId, orderId)))
      .limit(SINGLE_ROW_LIMIT);

    if (!row || !row.attachmentUrl) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ATTACHMENT_NOT_FOUND);
    }

    try {
      const object = await this.storage.getObjectStream(row.attachmentUrl);
      const ext = resolveExtension(object.contentType);

      return {
        stream: object.stream,
        contentType: object.contentType,
        sizeBytes: object.sizeBytes,
        filename: `${CHAT_ATTACHMENT_FILENAME_PREFIX}-${messageId}.${ext}`,
      };
    } catch (error) {
      if (error instanceof StorageObjectNotFoundError) {
        throw new NotFoundException(CHAT_ERROR_MESSAGES.ATTACHMENT_NOT_FOUND);
      }

      throw new ServiceUnavailableException(CHAT_ERROR_MESSAGES.STORAGE_UNAVAILABLE);
    }
  }

  private async verifyWritableParticipant(
    user: { role: RoleName; userId: number },
    orderId: number,
  ): Promise<OrderParticipantActor> {
    const actor = participantActor(user.role, user.userId);
    const participant = actor && (await orderParticipant(this.db, orderId, actor));

    if (!actor || !participant) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    if (participant.counterpartUserId === null || !canSendInOrder(participant.status, true)) {
      throw new ConflictException(sendRefusalMessage(participant.status));
    }

    return actor;
  }

  private async uploadNormalizedImage(buffer: Buffer): Promise<StoredObjectMetadata> {
    try {
      return await this.storage.uploadStream({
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
}
