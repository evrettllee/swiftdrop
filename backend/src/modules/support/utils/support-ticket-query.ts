import { and, desc, eq, ne, type SQL, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { courierWasOnOrder } from '@/common/database/courier-order-involvement';
import { authorUnreadCount } from '@/common/database/order-support-ticket';
import { ROLE } from '@/common/enums/role.enum';
import { SUPPORT_TICKET_STATUS } from '@/common/enums/support-ticket.enum';
import type { Database, Transaction } from '@/database/database.module';
import {
  addresses,
  messages,
  orders,
  supportMessageAttachments,
  supportTickets,
} from '@/database/schema';
import type { SupportAuthor } from '../types/support.types';

export const TICKET_STATE_COLUMNS = {
  ticketId: supportTickets.ticketId,
  userId: supportTickets.userId,
  status: supportTickets.status,
  awaitingStaff: supportTickets.awaitingStaff,
};

export function lastMessageOf(executor: Database | Transaction) {
  return executor
    .select({
      messageId: messages.messageId,
      text: messages.content,
      senderId: messages.senderId,
      sentAt: messages.sentAt,
    })
    .from(messages)
    .where(eq(messages.ticketId, supportTickets.ticketId))
    .orderBy(desc(messages.messageId))
    .limit(1)
    .as('last_message');
}

export function ticketFields(last: ReturnType<typeof lastMessageOf>) {
  return {
    ticketId: supportTickets.ticketId,
    userId: supportTickets.userId,
    topic: supportTickets.topic,
    subject: supportTickets.subject,
    status: supportTickets.status,
    awaitingStaff: supportTickets.awaitingStaff,
    lastMessageAt: supportTickets.lastMessageAt,
    createdAt: supportTickets.createdAt,
    closedAt: supportTickets.closedAt,
    orderId: supportTickets.orderId,
    orderStatus: orders.status,
    lastMessageText: last.text,
    lastMessageSenderId: last.senderId,
    lastMessageSentAt: last.sentAt,
    lastMessageAttachmentCount: sql<number>`(
      select count(*)::int from ${supportMessageAttachments}
      where ${supportMessageAttachments.messageId} = ${last.messageId}
    )`.as('last_message_attachment_count'),
    unreadCount: authorUnreadCount().as('unread_count'),
  };
}

export function ownTicket(userId: number, ticketId: number): SQL | undefined {
  return and(eq(supportTickets.ticketId, ticketId), eq(supportTickets.userId, userId));
}

export function ticketListRows(executor: Database | Transaction, sortValue: SQL<string>) {
  const last = lastMessageOf(executor);

  return executor
    .select({ ...ticketFields(last), sortValue })
    .from(supportTickets)
    .leftJoin(orders, eq(orders.orderId, supportTickets.orderId))
    .leftJoinLateral(last, sql`true`);
}

export function ticketDetailsRows(executor: Database | Transaction) {
  const last = lastMessageOf(executor);
  const delivery = alias(addresses, 'delivery');

  return executor
    .select({
      ...ticketFields(last),
      delivery: {
        city: delivery.city,
        street: delivery.street,
        house: delivery.house,
        apartment: delivery.apartment,
      },
    })
    .from(supportTickets)
    .leftJoin(orders, eq(orders.orderId, supportTickets.orderId))
    .leftJoin(delivery, eq(delivery.addressId, orders.deliveryAddressId))
    .leftJoinLateral(last, sql`true`);
}

export async function canUseSupportOrder(
  executor: Database | Transaction,
  author: SupportAuthor,
  orderId: number,
): Promise<boolean> {
  const access =
    author.role === ROLE.CLIENT
      ? eq(orders.clientId, author.userId)
      : courierWasOnOrder(executor, author.userId);
  const [row] = await executor
    .select({ orderId: orders.orderId })
    .from(orders)
    .where(and(eq(orders.orderId, orderId), access))
    .limit(SINGLE_ROW_LIMIT);

  return row !== undefined;
}

export async function findOpenOrderTicketId(
  executor: Database | Transaction,
  userId: number,
  orderId: number,
): Promise<number | null> {
  const [open] = await executor
    .select({ ticketId: supportTickets.ticketId })
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.orderId, orderId),
        eq(supportTickets.userId, userId),
        ne(supportTickets.status, SUPPORT_TICKET_STATUS.CLOSED),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);

  return open?.ticketId ?? null;
}
