import { Inject, Injectable, Logger } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { isAmbiguousCommitError } from '@/common/database/pg-errors';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { messages, supportTickets, users } from '@/database/schema';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type {
  SupportTicketState,
  SupportTransaction,
  TicketMessageInput,
  TicketMessageRow,
} from '../types/support.types';
import { insertSupportAttachmentsInTx } from '../utils/support-message-queries';
import { buildSupportNotificationInputs } from '../utils/support-notifications';
import { TICKET_STATE_COLUMNS } from '../utils/support-ticket-query';
import { SupportEventsService } from './support-events.service';

export class SupportCommitUncertainError extends Error {
  constructor(cause: unknown) {
    super('Support database transaction commit outcome is uncertain', { cause });
    this.name = 'SupportCommitUncertainError';
  }
}

@Injectable()
export class SupportMessageWriterService {
  private readonly logger = new Logger(SupportMessageWriterService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly events: SupportEventsService,
    private readonly notifications: NotificationsService,
  ) {}

  async run<T>(work: (supportTx: SupportTransaction) => Promise<T>): Promise<T> {
    const pending: SupportTransaction['pending'] = [];
    let txWorkFinished = false;
    let committed: {
      result: T;
      pendingNotifications: Awaited<ReturnType<NotificationsService['createManyInTx']>>;
    };

    try {
      committed = await this.db.transaction(async (tx) => {
        const value = await work({ tx, pending });
        const inputs = await buildSupportNotificationInputs(tx, pending);
        const created = await this.notifications.createManyInTx(tx, inputs);
        txWorkFinished = true;

        return { result: value, pendingNotifications: created };
      });
    } catch (error: unknown) {
      if (txWorkFinished && isAmbiguousCommitError(error)) {
        this.logger.warn('Support transaction commit outcome is uncertain; retaining objects');
        throw new SupportCommitUncertainError(error);
      }
      throw error;
    }

    this.publishSafely('events', () => this.events.publish(pending));
    this.publishSafely('notifications', () =>
      this.notifications.publish(committed.pendingNotifications),
    );

    return committed.result;
  }

  async write(supportTx: SupportTransaction, input: TicketMessageInput): Promise<TicketMessageRow> {
    const { tx } = supportTx;
    const [message] = await tx
      .insert(messages)
      .values({
        ticketId: input.ticketId,
        senderId: input.senderId,
        receiverId: null,
        content: input.text,
      })
      .returning({
        messageId: messages.messageId,
        senderId: messages.senderId,
        content: messages.content,
        sentAt: messages.sentAt,
        isRead: messages.isRead,
      });
    const savedAttachments = await insertSupportAttachmentsInTx(
      tx,
      message.messageId,
      input.attachments ?? [],
    );
    const firstResponse = input.fromStaff
      ? { firstResponseAt: sql`coalesce(${supportTickets.firstResponseAt}, ${message.sentAt})` }
      : {};
    const [ticket] = await tx
      .update(supportTickets)
      .set({ lastMessageAt: message.sentAt, awaitingStaff: !input.fromStaff, ...firstResponse })
      .where(eq(supportTickets.ticketId, input.ticketId))
      .returning(TICKET_STATE_COLUMNS);
    const [sender] = await tx
      .select({ senderFirstName: users.firstName, senderLastName: users.lastName })
      .from(users)
      .where(eq(users.userId, input.senderId))
      .limit(SINGLE_ROW_LIMIT);
    const row: TicketMessageRow = {
      ...message,
      ticketId: input.ticketId,
      ...sender,
      attachments: savedAttachments,
    };

    supportTx.pending.push({ kind: 'message', ticket, message: row, fromStaff: input.fromStaff });

    return row;
  }

  created(supportTx: SupportTransaction, ticket: SupportTicketState): void {
    supportTx.pending.push({ kind: 'created', ticket });
  }

  closed(supportTx: SupportTransaction, ticket: SupportTicketState, fromStaff = true): void {
    supportTx.pending.push({ kind: 'closed', ticket, fromStaff });
  }

  private publishSafely(target: string, publish: () => void): void {
    try {
      publish();
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      this.logger.error(`Post-commit support ${target} publish failed: ${reason}`);
    }
  }
}
