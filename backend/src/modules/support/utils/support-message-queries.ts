import { and, asc, eq, inArray, isNull, max, type SQL } from 'drizzle-orm';
import type { ListFetch } from '@/common/database/paginate';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { messages, supportMessageAttachments, users } from '@/database/schema';
import type { TicketMessageAttachmentRow, UploadedSupportAttachment } from '../types/support.types';

export type StoredSupportAttachmentRow = {
  attachmentId: number;
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
};

export function fetchTicketMessageRows(
  db: Database,
  { where, orderBy, limit, offset, sortValue }: ListFetch,
) {
  return db
    .select({
      messageId: messages.messageId,
      senderId: messages.senderId,
      content: messages.content,
      sentAt: messages.sentAt,
      isRead: messages.isRead,
      senderFirstName: users.firstName,
      senderLastName: users.lastName,
      sortValue,
    })
    .from(messages)
    .innerJoin(users, eq(users.userId, messages.senderId))
    .where(where)
    .orderBy(...orderBy)
    .limit(limit)
    .offset(offset);
}

export async function findMaxTicketMessageId(
  db: Database,
  where: SQL | undefined,
): Promise<number | null> {
  const [row] = await db
    .select({ maxId: max(messages.messageId) })
    .from(messages)
    .where(where);

  return row?.maxId ?? null;
}

export async function insertSupportAttachmentsInTx(
  tx: Transaction,
  messageId: number,
  attachments: readonly UploadedSupportAttachment[],
): Promise<TicketMessageAttachmentRow[]> {
  if (attachments.length === 0) {
    return [];
  }

  return tx
    .insert(supportMessageAttachments)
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
      attachmentId: supportMessageAttachments.attachmentId,
      messageId: supportMessageAttachments.messageId,
      position: supportMessageAttachments.position,
      mimeType: supportMessageAttachments.mimeType,
      sizeBytes: supportMessageAttachments.sizeBytes,
      width: supportMessageAttachments.width,
      height: supportMessageAttachments.height,
    });
}

export async function loadSupportAttachmentsByMessageIds(
  executor: Database | Transaction,
  messageIds: readonly number[],
): Promise<Map<number, TicketMessageAttachmentRow[]>> {
  const grouped = new Map<number, TicketMessageAttachmentRow[]>();

  if (messageIds.length === 0) {
    return grouped;
  }

  const rows = await executor
    .select({
      attachmentId: supportMessageAttachments.attachmentId,
      messageId: supportMessageAttachments.messageId,
      position: supportMessageAttachments.position,
      mimeType: supportMessageAttachments.mimeType,
      sizeBytes: supportMessageAttachments.sizeBytes,
      width: supportMessageAttachments.width,
      height: supportMessageAttachments.height,
    })
    .from(supportMessageAttachments)
    .where(inArray(supportMessageAttachments.messageId, messageIds))
    .orderBy(
      asc(supportMessageAttachments.messageId),
      asc(supportMessageAttachments.position),
      asc(supportMessageAttachments.attachmentId),
    );

  for (const row of rows) {
    const list = grouped.get(row.messageId) ?? [];
    list.push(row);
    grouped.set(row.messageId, list);
  }

  return grouped;
}

export async function findSupportAttachmentRecord(
  db: Database,
  ticketId: number,
  messageId: number,
  attachmentId: number,
): Promise<StoredSupportAttachmentRow | null> {
  const [row] = await db
    .select({
      attachmentId: supportMessageAttachments.attachmentId,
      objectKey: supportMessageAttachments.objectKey,
      mimeType: supportMessageAttachments.mimeType,
      sizeBytes: supportMessageAttachments.sizeBytes,
    })
    .from(supportMessageAttachments)
    .innerJoin(messages, eq(messages.messageId, supportMessageAttachments.messageId))
    .where(
      and(
        eq(supportMessageAttachments.attachmentId, attachmentId),
        eq(supportMessageAttachments.messageId, messageId),
        eq(messages.ticketId, ticketId),
        isNull(messages.orderId),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return row ?? null;
}
