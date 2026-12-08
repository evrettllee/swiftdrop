import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { findAccessibleTicket } from '@/common/database/ticket-access';
import { SUPPORT_TICKET_STATUS } from '@/common/enums/support-ticket.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { SUPPORT_MESSAGES } from '../constants/support.constants';
import { ticketIdParamSchema } from '../dto/support.dto';
import { ticketClosedError } from '../utils/support-message-rules';

type AuthenticatedSupportRequest = Request & {
  user?: AuthUser;
  params: Record<string, string | undefined>;
};

@Injectable()
export class SupportTicketWritableGuard implements CanActivate {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedSupportRequest>();
    const parsedTicketId = ticketIdParamSchema.safeParse({ ticketId: request.params.ticketId });

    if (!parsedTicketId.success) {
      throw new BadRequestException(
        parsedTicketId.error.issues[0]?.message ?? SUPPORT_MESSAGES.TICKET_ID_INVALID,
      );
    }

    const user = request.user;
    if (!user) {
      throw new NotFoundException(SUPPORT_MESSAGES.TICKET_NOT_FOUND);
    }

    const ticket = await findAccessibleTicket(this.db, parsedTicketId.data.ticketId, {
      userId: user.userId,
      role: user.role,
    });

    if (!ticket) {
      throw new NotFoundException(SUPPORT_MESSAGES.TICKET_NOT_FOUND);
    }

    if (ticket.status === SUPPORT_TICKET_STATUS.CLOSED) {
      throw ticketClosedError();
    }

    return true;
  }
}
