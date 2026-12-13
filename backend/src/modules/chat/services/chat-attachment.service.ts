import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  orderParticipant,
  type OrderParticipantActor,
  participantActor,
} from '@/common/database/order-participant';
import type { RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { StorageService } from '@/integrations/storage/services/storage.service';
import {
  CHAT_ATTACHMENT_CLEANUP_REASONS,
  CHAT_ATTACHMENT_FILENAME_PREFIX,
  CHAT_ERROR_MESSAGES,
  CHAT_VALIDATION_MESSAGES,
} from '../constants/chat.constants';
import { canSendInOrder, sendRefusalMessage } from '../mappers/chat-message.mapper';
import type { SentChatMessage } from '../types/chat.types';
import {
  findLegacyOrderAttachment,
  findOrderAttachmentById,
} from '../utils/chat-attachment-queries';
import {
  cleanupChatAttachments,
  clearMulterBuffers,
  streamChatAttachmentObject,
  uploadChatAttachmentBatch,
} from '../utils/chat-attachment-storage';
import { ChatImageService } from './chat-image.service';
import { ChatCommitUncertainError, ChatSendService } from './chat-send.service';

@Injectable()
export class ChatAttachmentService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly images: ChatImageService,
    private readonly storage: StorageService,
    private readonly chatSend: ChatSendService,
  ) {}

  async sendAttachments(
    user: { role: RoleName; userId: number },
    orderId: number,
    files: readonly Express.Multer.File[],
    content: string | null,
  ): Promise<SentChatMessage> {
    if (files.length === 0) {
      throw new BadRequestException(CHAT_VALIDATION_MESSAGES.ATTACHMENT_REQUIRED);
    }

    try {
      const actor = await this.verifyParticipant(user, orderId, true);
      this.images.inspectBatch(files);
      const uploaded = await uploadChatAttachmentBatch(this.storage, this.images, files);

      try {
        return await this.chatSend.saveWithAttachments(actor, orderId, content, uploaded);
      } catch (error) {
        if (!(error instanceof ChatCommitUncertainError)) {
          await cleanupChatAttachments(
            this.storage,
            uploaded,
            CHAT_ATTACHMENT_CLEANUP_REASONS.PERSIST_FAILED,
          );
        }

        throw error;
      }
    } finally {
      clearMulterBuffers(files);
    }
  }

  async getAttachmentStreamById(
    user: { role: RoleName; userId: number },
    orderId: number,
    messageId: number,
    attachmentId: number,
  ): Promise<PrivateImageStream> {
    await this.verifyParticipant(user, orderId, false);
    const row = await findOrderAttachmentById(this.db, orderId, messageId, attachmentId);

    if (!row) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ATTACHMENT_NOT_FOUND);
    }

    return streamChatAttachmentObject(
      this.storage,
      row.objectKey,
      `${CHAT_ATTACHMENT_FILENAME_PREFIX}-${messageId}-${attachmentId}`,
      row.mimeType,
    );
  }

  async getLegacyAttachmentStream(
    user: { role: RoleName; userId: number },
    orderId: number,
    messageId: number,
  ): Promise<PrivateImageStream> {
    await this.verifyParticipant(user, orderId, false);
    const row = await findLegacyOrderAttachment(this.db, orderId, messageId);

    if (!row) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ATTACHMENT_NOT_FOUND);
    }

    return streamChatAttachmentObject(
      this.storage,
      row.objectKey,
      `${CHAT_ATTACHMENT_FILENAME_PREFIX}-${messageId}`,
      row.mimeType,
    );
  }

  private async verifyParticipant(
    user: { role: RoleName; userId: number },
    orderId: number,
    requireWritable: boolean,
  ): Promise<OrderParticipantActor> {
    const actor = participantActor(user.role, user.userId);
    const participant = actor && (await orderParticipant(this.db, orderId, actor));

    if (!actor || !participant) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    if (
      requireWritable &&
      (participant.counterpartUserId === null || !canSendInOrder(participant.status, true))
    ) {
      throw new ConflictException(sendRefusalMessage(participant.status));
    }

    return actor;
  }
}
