import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { withLockConflict } from '@/common/database/lock-conflict';
import { orderParticipant, participantActor } from '@/common/database/order-participant';
import type { OrderParticipantActor } from '@/common/database/order-participant';
import { isAmbiguousCommitError } from '@/common/database/pg-errors';
import type { RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { messages } from '@/database/schema';
import { SOCKET_EVENTS } from '@/modules/realtime/constants/socket-events.constants';
import { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { CHAT_ERROR_MESSAGES } from '../constants/chat.constants';
import { canSendInOrder, sendRefusalMessage, toChatMessage } from '../mappers/chat-message.mapper';
import type { ChatMessage, SentChatMessage, UploadedChatAttachment } from '../types/chat.types';
import { insertOrderAttachmentsInTx } from '../utils/chat-attachment-queries';

export class ChatCommitUncertainError extends Error {
  constructor(cause: unknown) {
    super('Chat database transaction commit outcome is uncertain', { cause });
    this.name = 'ChatCommitUncertainError';
  }
}

@Injectable()
export class ChatSendService {
  private readonly logger = new Logger(ChatSendService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly events: RealtimeEventsService,
  ) {}

  async send(
    user: { role: RoleName; userId: number },
    orderId: number,
    content: string,
  ): Promise<SentChatMessage> {
    const actor = participantActor(user.role, user.userId);
    if (!actor) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    return this.commitAndPublish(actor, orderId, content, []);
  }

  async saveWithAttachments(
    actor: OrderParticipantActor,
    orderId: number,
    content: string | null,
    attachments: readonly UploadedChatAttachment[],
  ): Promise<SentChatMessage> {
    return this.commitAndPublish(actor, orderId, content, attachments);
  }

  private async commitAndPublish(
    actor: OrderParticipantActor,
    orderId: number,
    content: string | null,
    attachments: readonly UploadedChatAttachment[],
  ): Promise<SentChatMessage> {
    let txWorkFinished = false;
    let message: ChatMessage;

    try {
      message = await withLockConflict(
        () =>
          this.db.transaction(async (tx) => {
            const saved = await this.save(tx, actor, orderId, content, attachments);
            txWorkFinished = true;
            return saved;
          }),
        CHAT_ERROR_MESSAGES.BUSY,
      );
    } catch (error) {
      if (txWorkFinished && isAmbiguousCommitError(error)) {
        this.logger.warn(`Chat transaction commit outcome is uncertain for order ${orderId}`);
        throw new ChatCommitUncertainError(error);
      }
      throw error;
    }

    this.events.toOrder(orderId, SOCKET_EVENTS.MESSAGE_NEW, { orderId, message });

    return { message };
  }

  private async save(
    tx: Transaction,
    actor: OrderParticipantActor,
    orderId: number,
    content: string | null,
    attachments: readonly UploadedChatAttachment[],
  ): Promise<ChatMessage> {
    const participant = await orderParticipant(tx, orderId, actor, { lockOrder: true });
    const receiverId = participant?.counterpartUserId ?? null;

    if (!participant) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }
    if (receiverId === null || !canSendInOrder(participant.status, true)) {
      throw new ConflictException(sendRefusalMessage(participant.status));
    }

    const [row] = await tx
      .insert(messages)
      .values({ senderId: actor.userId, receiverId, orderId, content, attachmentUrl: null })
      .returning({
        messageId: messages.messageId,
        senderId: messages.senderId,
        content: messages.content,
        attachmentUrl: messages.attachmentUrl,
        sentAt: messages.sentAt,
        isRead: messages.isRead,
      });
    const savedAttachments = await insertOrderAttachmentsInTx(tx, row.messageId, attachments);
    const messageRow = { ...row, attachments: savedAttachments };

    return toChatMessage(messageRow, participant.clientUserId, orderId);
  }
}
