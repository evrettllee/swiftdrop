import { and, eq, isNull } from 'drizzle-orm';
import { NOTIFICATION_CATEGORY } from '@/common/enums/notification-category.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Transaction } from '@/database/database.module';
import { messages, roles, users } from '@/database/schema';
import { NOTIFICATION_EVENT_TEMPLATES } from '@/modules/notifications/constants/notification-texts.constants';
import type { CreateNotificationInput } from '@/modules/notifications/types/notifications.types';
import { findActiveUserIdsByRole } from '@/modules/notifications/utils/notifications-queries';
import type { SupportPendingEvent } from '../types/support.types';

async function findParticipatingManagerIds(tx: Transaction, ticketId: number): Promise<number[]> {
  const rows = await tx
    .selectDistinct({ userId: users.userId })
    .from(messages)
    .innerJoin(users, eq(users.userId, messages.senderId))
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .where(
      and(
        eq(messages.ticketId, ticketId),
        eq(roles.name, ROLE.MANAGER),
        isNull(users.deletedAt),
        eq(users.isBlocked, false),
      ),
    );

  return rows.map((row) => row.userId);
}

async function forCreatedEvent(
  tx: Transaction,
  event: Extract<SupportPendingEvent, { kind: 'created' }>,
): Promise<CreateNotificationInput[]> {
  const managerIds = await findActiveUserIdsByRole(tx, ROLE.MANAGER);
  const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CREATED];

  return managerIds.map((userId) => ({
    userId,
    category: NOTIFICATION_CATEGORY.SUPPORT,
    eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CREATED,
    title: template.title,
    body: template.body(event.ticket.ticketId),
    payload: { ticketId: event.ticket.ticketId },
    eventKey: `support_created:${event.ticket.ticketId}`,
  }));
}

async function forMessageEvent(
  tx: Transaction,
  event: Extract<SupportPendingEvent, { kind: 'message' }>,
): Promise<CreateNotificationInput[]> {
  const recipients = event.fromStaff
    ? [event.ticket.userId]
    : await findParticipatingManagerIds(tx, event.ticket.ticketId);
  const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY];

  return recipients.map((userId) => ({
    userId,
    category: NOTIFICATION_CATEGORY.SUPPORT,
    eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_REPLY,
    title: template.title,
    body: template.body(event.ticket.ticketId),
    payload: { ticketId: event.ticket.ticketId, messageId: event.message.messageId },
    eventKey: `support_message:${event.message.messageId}`,
  }));
}

async function forClosedEvent(
  tx: Transaction,
  event: Extract<SupportPendingEvent, { kind: 'closed' }>,
): Promise<CreateNotificationInput[]> {
  const recipients =
    event.fromStaff !== false
      ? [event.ticket.userId]
      : await findParticipatingManagerIds(tx, event.ticket.ticketId);
  const template = NOTIFICATION_EVENT_TEMPLATES[NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CLOSED];

  return recipients.map((userId) => ({
    userId,
    category: NOTIFICATION_CATEGORY.SUPPORT,
    eventType: NOTIFICATION_EVENT_TYPE.SUPPORT_TICKET_CLOSED,
    title: template.title,
    body: template.body(event.ticket.ticketId),
    payload: { ticketId: event.ticket.ticketId },
    eventKey: `support_closed:${event.ticket.ticketId}`,
  }));
}

export async function buildSupportNotificationInputs(
  tx: Transaction,
  pending: readonly SupportPendingEvent[],
): Promise<CreateNotificationInput[]> {
  const inputs: CreateNotificationInput[] = [];
  const hasCreated = pending.some((event) => event.kind === 'created');

  for (const event of pending) {
    if (event.kind === 'created') {
      inputs.push(...(await forCreatedEvent(tx, event)));
    } else if (event.kind === 'message' && !hasCreated) {
      inputs.push(...(await forMessageEvent(tx, event)));
    } else if (event.kind === 'closed') {
      inputs.push(...(await forClosedEvent(tx, event)));
    }
  }

  return inputs;
}
