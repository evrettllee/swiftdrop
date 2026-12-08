import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { withLockConflict } from '@/common/database/lock-conflict';
import { orderParticipant, participantActor } from '@/common/database/order-participant';
import type { OrderParticipantActor } from '@/common/database/order-participant';
import { isAmbiguousCommitError } from '@/common/database/pg-errors';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import type { RoleName } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { messages } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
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
    private readonly notifications: NotificationsService,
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
    let committed: { message: ChatMessage; pendingNotifications: PublishedNotification[] };

    try {
      committed = await withLockConflict(
        () =>
          this.db.transaction(async (tx) => {
            const result = await this.save(tx, actor, orderId, content, attachments);
            txWorkFinished = true;
            return result;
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

    const { message, pendingNotifications } = committed;
    this.events.toOrder(orderId, SOCKET_EVENTS.MESSAGE_NEW, { orderId, message });
    this.notifications.publish(pendingNotifications);

    return { message };
  }

  private async save(
    tx: Transaction,
    actor: OrderParticipantActor,
    orderId: number,
    content: string | null,
    attachments: readonly UploadedChatAttachment[],
  ): Promise<{ message: ChatMessage; pendingNotifications: PublishedNotification[] }> {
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
    const noteArgs = [tx, actor.userId, receiverId, orderId, row.messageId] as const;
    const pendingNotifications = await this.createChatNotification(...noteArgs);
    const messageRow = { ...row, attachments: savedAttachments };

    return {
      message: toChatMessage(messageRow, participant.clientUserId, orderId),
      pendingNotifications,
    };
  }

  private createChatNotification(
    tx: Transaction,
    senderId: number,
    receiverId: number,
    orderId: number,
    messageId: number,
  ): Promise<PublishedNotification[]> {
    if (receiverId === senderId) {
      return Promise.resolve([]);
    }
    const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE];

    return this.notifications.createInTx(tx, {
      userId: receiverId,
      category: NOTIFICATION_CATEGORY.CHAT,
      eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
      title: template.title,
      body: template.body(orderId),
      payload: { orderId, messageId },
      eventKey: `chat_message:${messageId}`,
    });
  }
}
