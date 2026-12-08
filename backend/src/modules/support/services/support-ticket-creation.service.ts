import {
  BadRequestException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SUPPORT_TICKETS_ONE_OPEN_PER_ORDER_INDEX } from '@/common/constants/database.constants';
import { getUniqueViolationConstraint } from '@/common/database/pg-errors';
import { lockActiveTicketActor } from '@/common/database/ticket-access';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { supportTickets } from '@/database/schema';
import {
  SUPPORT_ATTACHMENT_CLEANUP_REASONS,
  SUPPORT_ATTACHMENT_MESSAGES,
} from '../constants/support-attachments.constants';
import { SUPPORT_MESSAGES, TICKET_TOPICS_BY_ROLE } from '../constants/support.constants';
import type { CreateTicketPayload } from '../dto/support-multipart.dto';
import type {
  SupportAuthor,
  SupportTransaction,
  TicketDetails,
  UploadedSupportAttachment,
} from '../types/support.types';
import { ticketAlreadyOpenError } from '../utils/support-message-rules';
import {
  canUseSupportOrder,
  findOpenOrderTicketId,
  TICKET_STATE_COLUMNS,
} from '../utils/support-ticket-query';
import { SupportAttachmentsService } from './support-attachments.service';
import {
  SupportCommitUncertainError,
  SupportMessageWriterService,
} from './support-message-writer.service';
import { SupportTicketsService } from './support-tickets.service';

export function isTopicAllowed(
  author: SupportAuthor,
  topic: CreateTicketPayload['topic'],
): boolean {
  return TICKET_TOPICS_BY_ROLE[author.role].includes(topic);
}

@Injectable()
export class SupportTicketCreationService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly writer: SupportMessageWriterService,
    private readonly tickets: SupportTicketsService,
    private readonly attachments: SupportAttachmentsService,
  ) {}

  async create(
    author: SupportAuthor,
    dto: CreateTicketPayload,
    files: readonly Express.Multer.File[] = [],
  ): Promise<TicketDetails> {
    if (!isTopicAllowed(author, dto.topic)) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: SUPPORT_MESSAGES.TOPIC_NOT_ALLOWED,
      });
    }

    if (dto.message === null && files.length === 0) {
      throw new BadRequestException(SUPPORT_ATTACHMENT_MESSAGES.TEXT_OR_PHOTO_REQUIRED);
    }

    this.attachments.inspectFiles(files);
    await this.precheckOrderEligibility(author, dto.orderId);

    const uploaded = await this.attachments.uploadMessageImages(files);
    let ticketId: number;

    try {
      ticketId = await this.writer.run((supportTx) =>
        this.insert(supportTx, author, dto, uploaded),
      );
    } catch (error: unknown) {
      if (error instanceof SupportCommitUncertainError) {
        throw error;
      }

      await this.attachments.cleanupUploaded(
        uploaded,
        SUPPORT_ATTACHMENT_CLEANUP_REASONS.PERSIST_FAILED,
      );
      return this.refuseDuplicate(error, author, dto.orderId);
    }

    return this.tickets.get(author, ticketId);
  }

  private async precheckOrderEligibility(
    author: SupportAuthor,
    orderId: number | null,
  ): Promise<void> {
    if (orderId === null) {
      return;
    }

    if (!(await canUseSupportOrder(this.db, author, orderId))) {
      throw new NotFoundException(SUPPORT_MESSAGES.ORDER_NOT_FOUND);
    }

    const openTicketId = await findOpenOrderTicketId(this.db, author.userId, orderId);
    if (openTicketId !== null) {
      throw ticketAlreadyOpenError(openTicketId);
    }
  }

  private async insert(
    supportTx: SupportTransaction,
    author: SupportAuthor,
    dto: CreateTicketPayload,
    uploaded: readonly UploadedSupportAttachment[],
  ): Promise<number> {
    const { tx } = supportTx;

    await lockActiveTicketActor(tx, author);

    if (dto.orderId !== null && !(await canUseSupportOrder(tx, author, dto.orderId))) {
      throw new NotFoundException(SUPPORT_MESSAGES.ORDER_NOT_FOUND);
    }

    const [ticket] = await tx
      .insert(supportTickets)
      .values({
        userId: author.userId,
        orderId: dto.orderId,
        topic: dto.topic,
        subject: dto.subject,
      })
      .returning(TICKET_STATE_COLUMNS);

    await this.writer.write(supportTx, {
      ticketId: ticket.ticketId,
      senderId: author.userId,
      text: dto.message,
      fromStaff: false,
      attachments: uploaded,
    });
    this.writer.created(supportTx, ticket);

    return ticket.ticketId;
  }

  private async refuseDuplicate(
    error: unknown,
    author: SupportAuthor,
    orderId: number | null,
  ): Promise<never> {
    if (
      orderId === null ||
      getUniqueViolationConstraint(error) !== SUPPORT_TICKETS_ONE_OPEN_PER_ORDER_INDEX
    ) {
      throw error;
    }
    throw ticketAlreadyOpenError(await findOpenOrderTicketId(this.db, author.userId, orderId));
  }
}
