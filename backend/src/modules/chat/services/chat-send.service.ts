import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { withLockConflict } from '@/common/database/lock-conflict';
import {
  orderParticipant,
  type OrderParticipantActor,
  participantActor,
} from '@/common/database/order-participant';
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
import type { ChatMessage, MessageNewEvent, SentChatMessage } from '../types/chat.types';

@Injectable()
export class ChatSendService {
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
    return this.saveAndPublish(user, orderId, content, null);
  }

  async saveWithAttachment(
    actor: OrderParticipantActor,
    orderId: number,
    content: string | null,
    attachmentKey: string,
  ): Promise<SentChatMessage> {
    return this.commitAndPublish(actor, orderId, content, attachmentKey);
  }

  private async saveAndPublish(
    user: { role: RoleName; userId: number },
    orderId: number,
    content: string | null,
    attachmentUrl: string | null,
  ): Promise<SentChatMessage> {
    const actor = participantActor(user.role, user.userId);

    if (!actor) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    return this.commitAndPublish(actor, orderId, content, attachmentUrl);
  }

  private async commitAndPublish(
    actor: OrderParticipantActor,
    orderId: number,
    content: string | null,
    attachmentUrl: string | null,
  ): Promise<SentChatMessage> {
    const { message, pendingNotifications } = await withLockConflict(
      () => this.db.transaction((tx) => this.save(tx, actor, orderId, content, attachmentUrl)),
      CHAT_ERROR_MESSAGES.BUSY,
    );
    this.publish(orderId, message);
    this.notifications.publish(pendingNotifications);

    return { message };
  }

  private async save(
    tx: Transaction,
    actor: OrderParticipantActor,
    orderId: number,
    content: string | null,
    attachmentUrl: string | null,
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
      .values({ senderId: actor.userId, receiverId, orderId, content, attachmentUrl })
      .returning({
        messageId: messages.messageId,
        senderId: messages.senderId,
        content: messages.content,
        attachmentUrl: messages.attachmentUrl,
        sentAt: messages.sentAt,
        isRead: messages.isRead,
      });
    const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE];
    const pendingNotifications =
      receiverId === actor.userId
        ? []
        : await this.notifications.createInTx(tx, {
            userId: receiverId,
            category: NOTIFICATION_CATEGORY.CHAT,
            eventType: NOTIFICATION_EVENT_TYPE.ORDER_CHAT_MESSAGE,
            title: template.title,
            body: template.body(orderId),
            payload: { orderId, messageId: row.messageId },
            eventKey: `chat_message:${row.messageId}`,
          });

    return {
      message: toChatMessage(row, participant.clientUserId, orderId),
      pendingNotifications,
    };
  }

  private publish(orderId: number, message: ChatMessage): void {
    const event: MessageNewEvent = { orderId, message };

    this.events.toOrder(orderId, SOCKET_EVENTS.MESSAGE_NEW, event);
  }
}
