import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { withLockConflict } from '@/common/database/lock-conflict';
import { mapPageItems, paginate } from '@/common/database/paginate';
import {
  type AccessibleTicket,
  findAccessibleTicket,
  isTicketStaff,
  lockActiveTicketActor,
  type TicketActor,
} from '@/common/database/ticket-access';
import { SUPPORT_TICKET_STATUS } from '@/common/enums/support-ticket.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { messages } from '@/database/schema';
import {
  SUPPORT_ATTACHMENT_CLEANUP_REASONS,
  SUPPORT_ATTACHMENT_MESSAGES,
} from '../constants/support-attachments.constants';
import { SUPPORT_MESSAGES } from '../constants/support.constants';
import type { TicketMessagesDto } from '../dto/support.dto';
import { toTicketMessage } from '../mappers/support.mapper';
import type {
  TicketMessage,
  TicketMessageRow,
  TicketMessagesPage,
  TicketReadResult,
} from '../types/support.types';
import {
  fetchTicketMessageRows,
  findMaxTicketMessageId,
  loadSupportAttachmentsByMessageIds,
} from '../utils/support-message-queries';
import { readerOf, ticketClosedError, unreadFor, viewerOf } from '../utils/support-message-rules';
import { TICKET_MESSAGES_SORT } from '../utils/support-sort';
import { SupportAttachmentsService } from './support-attachments.service';
import { SupportEventsService } from './support-events.service';
import {
  SupportCommitUncertainError,
  SupportMessageWriterService,
} from './support-message-writer.service';

@Injectable()
export class SupportTicketMessagesService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly writer: SupportMessageWriterService,
    private readonly attachments: SupportAttachmentsService,
    private readonly events: SupportEventsService,
  ) {}

  async list(
    actor: TicketActor,
    ticketId: number,
    query: TicketMessagesDto,
  ): Promise<TicketMessagesPage> {
    const ticket = await this.findOrFail(this.db, actor, ticketId);
    const page = await paginate(query, {
      whitelist: TICKET_MESSAGES_SORT.whitelist,
      idColumn: messages.messageId,
      where: eq(messages.ticketId, ticketId),
      fetch: (options) => fetchTicketMessageRows(this.db, options),
      count: (condition) => this.db.$count(messages, condition),
      maxId: (condition) => findMaxTicketMessageId(this.db, condition),
      idOf: (row) => row.messageId,
    });
    const attachmentMap = await loadSupportAttachmentsByMessageIds(
      this.db,
      page.items.map((row) => row.messageId),
    );
    const viewer = viewerOf(actor);

    return mapPageItems(page, (row) =>
      toTicketMessage(
        { ...row, ticketId, attachments: attachmentMap.get(row.messageId) ?? [] },
        ticket.userId,
        viewer,
      ),
    );
  }

  async send(
    actor: TicketActor,
    ticketId: number,
    text: string | null,
    files: readonly Express.Multer.File[] = [],
  ): Promise<TicketMessage> {
    if (text === null && files.length === 0) {
      throw new BadRequestException(SUPPORT_ATTACHMENT_MESSAGES.TEXT_OR_PHOTO_REQUIRED);
    }

    const prechecked = await this.findOrFail(this.db, actor, ticketId);
    if (prechecked.status === SUPPORT_TICKET_STATUS.CLOSED) {
      throw ticketClosedError();
    }

    const uploaded = await this.attachments.uploadMessageImages(files);
    let committed: { row: TicketMessageRow; authorId: number };

    try {
      committed = await withLockConflict(
        () =>
          this.writer.run(async (supportTx) => {
            await lockActiveTicketActor(supportTx.tx, actor);
            const ticket = await this.findOrFail(supportTx.tx, actor, ticketId, true);

            if (ticket.status === SUPPORT_TICKET_STATUS.CLOSED) {
              throw ticketClosedError();
            }

            const written = await this.writer.write(supportTx, {
              ticketId,
              senderId: actor.userId,
              text,
              fromStaff: isTicketStaff(actor.role),
              attachments: uploaded,
            });

            return { row: written, authorId: ticket.userId };
          }),
        SUPPORT_MESSAGES.BUSY,
      );
    } catch (error) {
      if (error instanceof SupportCommitUncertainError) {
        throw error;
      }

      await this.attachments.cleanupUploaded(
        uploaded,
        SUPPORT_ATTACHMENT_CLEANUP_REASONS.PERSIST_FAILED,
      );
      throw error;
    }

    return toTicketMessage(committed.row, committed.authorId, viewerOf(actor));
  }

  async markRead(actor: TicketActor, ticketId: number): Promise<TicketReadResult> {
    const ticket = await this.findOrFail(this.db, actor, ticketId);
    const marked = await this.db
      .update(messages)
      .set({ isRead: true })
      .where(and(unreadFor(actor, ticket), sql`${messages.sentAt} <= now()`))
      .returning({ messageId: messages.messageId });
    const unreadCount = await this.db.$count(messages, unreadFor(actor, ticket));

    if (marked.length > 0) {
      this.events.read(ticketId, readerOf(actor));
    }

    return { readCount: marked.length, unreadCount };
  }

  private async findOrFail(
    executor: Database | Transaction,
    actor: TicketActor,
    ticketId: number,
    lock = false,
  ): Promise<AccessibleTicket> {
    const ticket = await findAccessibleTicket(executor, ticketId, actor, { lock });

    if (!ticket) {
      throw new NotFoundException(SUPPORT_MESSAGES.TICKET_NOT_FOUND);
    }

    return ticket;
  }
}
