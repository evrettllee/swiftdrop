import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { CHAT_WRITABLE_STATUSES } from '@/common/constants/orders.constants';
import type { OrderStatus } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import {
  CHAT_ERROR_MESSAGES,
  CHAT_NOT_OPEN_STATUSES,
  CHAT_ROUTES,
} from '../constants/chat.constants';
import type {
  ChatAttachment,
  ChatHistoryPage,
  ChatMessage,
  ChatMessageRow,
} from '../types/chat.types';

const writableStatuses = new Set<OrderStatus>(CHAT_WRITABLE_STATUSES);
const notOpenStatuses = new Set<OrderStatus>(CHAT_NOT_OPEN_STATUSES);

export function toChatAttachmentUrl(orderId: number, messageId: number): string {
  return `/${GLOBAL_PREFIX}/${CHAT_ROUTES.BASE}/${orderId}/messages/${messageId}/attachment`;
}

export function toChatAttachmentItemUrl(
  orderId: number,
  messageId: number,
  attachmentId: number,
): string {
  return `/${GLOBAL_PREFIX}/${CHAT_ROUTES.BASE}/${orderId}/messages/${messageId}/attachments/${attachmentId}`;
}

export function toChatMessage(
  row: ChatMessageRow,
  clientUserId: number,
  orderId: number,
): ChatMessage {
  const ordered = [...(row.attachments ?? [])].sort(
    (left, right) => left.position - right.position || left.attachmentId - right.attachmentId,
  );
  const attachments: ChatAttachment[] = ordered.map((item) => ({
    attachmentId: item.attachmentId,
    url: toChatAttachmentItemUrl(orderId, row.messageId, item.attachmentId),
    mimeType: item.mimeType,
    sizeBytes: item.sizeBytes,
    width: item.width,
    height: item.height,
  }));
  const legacyUrl = row.attachmentUrl ? toChatAttachmentUrl(orderId, row.messageId) : null;

  return {
    messageId: row.messageId,
    senderRole: row.senderId === clientUserId ? ROLE.CLIENT : ROLE.COURIER,
    content: row.content ?? '',
    attachmentUrl: attachments[0]?.url ?? legacyUrl,
    attachments,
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
