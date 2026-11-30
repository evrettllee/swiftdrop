import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { CHAT_WRITABLE_STATUSES } from '@/common/constants/orders.constants';
import type { OrderStatus } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import {
  CHAT_ERROR_MESSAGES,
  CHAT_NOT_OPEN_STATUSES,
  CHAT_ROUTES,
} from '../constants/chat.constants';
import type { ChatHistoryPage, ChatMessage, ChatMessageRow } from '../types/chat.types';

const writableStatuses = new Set<OrderStatus>(CHAT_WRITABLE_STATUSES);
const notOpenStatuses = new Set<OrderStatus>(CHAT_NOT_OPEN_STATUSES);

export function toChatAttachmentUrl(orderId: number, messageId: number): string {
  return `/${GLOBAL_PREFIX}/${CHAT_ROUTES.BASE}/${orderId}/messages/${messageId}/attachment`;
}

export function toChatMessage(
  row: ChatMessageRow,
  clientUserId: number,
  orderId: number,
): ChatMessage {
  return {
    messageId: row.messageId,
    senderRole: row.senderId === clientUserId ? ROLE.CLIENT : ROLE.COURIER,
    content: row.content ?? '',
    attachmentUrl: row.attachmentUrl ? toChatAttachmentUrl(orderId, row.messageId) : null,
    sentAt: row.sentAt.toISOString(),
    isRead: row.isRead,
  };
}

export function toChatHistoryPage(
  rows: readonly ChatMessageRow[],
  limit: number,
  clientUserId: number,
  orderId: number,
): ChatHistoryPage {
  const page = rows.slice(0, limit);
  const hasMore = rows.length > limit;

  return {
    items: page.map((row) => toChatMessage(row, clientUserId, orderId)).reverse(),
    nextBeforeId: hasMore ? page[page.length - 1].messageId : null,
  };
}

export function canSendInOrder(status: OrderStatus, hasCourier: boolean): boolean {
  return hasCourier && writableStatuses.has(status);
}

export function sendRefusalMessage(status: OrderStatus): string {
  return notOpenStatuses.has(status)
    ? CHAT_ERROR_MESSAGES.CHAT_NOT_OPEN
    : CHAT_ERROR_MESSAGES.CHAT_CLOSED;
}
