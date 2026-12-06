import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { messages, orderMessageAttachments } from '@/database/schema';
import type { ChatMessageAttachmentRow, UploadedChatAttachment } from '../types/chat.types';

export type StoredOrderAttachmentRow = {
  attachmentId: number;
  objectKey: string;
  mimeType: string;
  sizeBytes: number | null;
};

export async function insertOrderAttachmentsInTx(
  tx: Transaction,
  messageId: number,
  attachments: readonly UploadedChatAttachment[],
): Promise<ChatMessageAttachmentRow[]> {
  if (attachments.length === 0) {
    return [];
  }

  return tx
    .insert(orderMessageAttachments)
    .values(
      attachments.map((item) => ({
        messageId,
        position: item.position,
        objectKey: item.objectKey,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        width: item.width,
        height: item.height,
      })),
    )
    .returning({
      attachmentId: orderMessageAttachments.attachmentId,
      messageId: orderMessageAttachments.messageId,
      position: orderMessageAttachments.position,
      mimeType: orderMessageAttachments.mimeType,
      sizeBytes: orderMessageAttachments.sizeBytes,
      width: orderMessageAttachments.width,
      height: orderMessageAttachments.height,
    });
}

export async function loadOrderAttachmentsByMessageIds(
  executor: Database | Transaction,
  messageIds: readonly number[],
): Promise<Map<number, ChatMessageAttachmentRow[]>> {
  const grouped = new Map<number, ChatMessageAttachmentRow[]>();

  if (messageIds.length === 0) {
    return grouped;
  }

  const rows = await executor
    .select({
      attachmentId: orderMessageAttachments.attachmentId,
      messageId: orderMessageAttachments.messageId,
      position: orderMessageAttachments.position,
      mimeType: orderMessageAttachments.mimeType,
      sizeBytes: orderMessageAttachments.sizeBytes,
      width: orderMessageAttachments.width,
      height: orderMessageAttachments.height,
    })
    .from(orderMessageAttachments)
    .where(inArray(orderMessageAttachments.messageId, messageIds))
    .orderBy(
      asc(orderMessageAttachments.messageId),
      asc(orderMessageAttachments.position),
      asc(orderMessageAttachments.attachmentId),
    );

  for (const row of rows) {
    const list = grouped.get(row.messageId) ?? [];
    list.push(row);
    grouped.set(row.messageId, list);
  }

  return grouped;
}

export async function findOrderAttachmentById(
  db: Database,
  orderId: number,
  messageId: number,
  attachmentId: number,
): Promise<StoredOrderAttachmentRow | null> {
  const [row] = await db
    .select({
      attachmentId: orderMessageAttachments.attachmentId,
      objectKey: orderMessageAttachments.objectKey,
      mimeType: orderMessageAttachments.mimeType,
      sizeBytes: orderMessageAttachments.sizeBytes,
    })
    .from(orderMessageAttachments)
    .innerJoin(messages, eq(messages.messageId, orderMessageAttachments.messageId))
    .where(
      and(
        eq(orderMessageAttachments.attachmentId, attachmentId),
        eq(orderMessageAttachments.messageId, messageId),
        eq(messages.orderId, orderId),
        isNull(messages.ticketId),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return row ?? null;
}

export async function findLegacyOrderAttachment(
  db: Database,
  orderId: number,
  messageId: number,
): Promise<{ objectKey: string; mimeType: string | null; sizeBytes: number } | null> {
  const [child] = await db
    .select({
      objectKey: orderMessageAttachments.objectKey,
      mimeType: orderMessageAttachments.mimeType,
      sizeBytes: orderMessageAttachments.sizeBytes,
    })
    .from(orderMessageAttachments)
    .innerJoin(messages, eq(messages.messageId, orderMessageAttachments.messageId))
    .where(
      and(
        eq(orderMessageAttachments.messageId, messageId),
        eq(messages.orderId, orderId),
        isNull(messages.ticketId),
      ),
    )
    .orderBy(asc(orderMessageAttachments.position), asc(orderMessageAttachments.attachmentId))
    .limit(SINGLE_ROW_LIMIT);

  if (child) {
    return {
      objectKey: child.objectKey,
      mimeType: child.mimeType,
      sizeBytes: child.sizeBytes ?? 0,
    };
  }

  const [row] = await db
    .select({ attachmentUrl: messages.attachmentUrl })
    .from(messages)
    .where(and(eq(messages.messageId, messageId), eq(messages.orderId, orderId)))
    .limit(SINGLE_ROW_LIMIT);

  return row?.attachmentUrl
    ? { objectKey: row.attachmentUrl, mimeType: null, sizeBytes: 0 }
    : null;
}
