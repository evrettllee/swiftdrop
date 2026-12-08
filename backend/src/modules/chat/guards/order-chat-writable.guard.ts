import {
  BadRequestException,
  type CanActivate,
  ConflictException,
  type ExecutionContext,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { orderParticipant, participantActor } from '@/common/database/order-participant';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { ORDERS_VALIDATION_MESSAGES } from '@/modules/orders/constants/orders.constants';
import { orderIdParamSchema } from '@/modules/orders/dto/order-id-param.dto';
import { CHAT_ERROR_MESSAGES } from '../constants/chat.constants';
import { canSendInOrder, sendRefusalMessage } from '../mappers/chat-message.mapper';

type AuthenticatedOrderRequest = Request & {
  user?: AuthUser;
  params: Record<string, string | undefined>;
};

@Injectable()
export class OrderChatWritableGuard implements CanActivate {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedOrderRequest>();
    const parsedOrderId = orderIdParamSchema.safeParse({ orderId: request.params.orderId });

    if (!parsedOrderId.success) {
      throw new BadRequestException(
        parsedOrderId.error.issues[0]?.message ?? ORDERS_VALIDATION_MESSAGES.ORDER_ID_INVALID,
      );
    }

    const user = request.user;
    const actor = user ? participantActor(user.role, user.userId) : null;

    if (!actor) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    const participant = await orderParticipant(this.db, parsedOrderId.data.orderId, actor);

    if (!participant) {
      throw new NotFoundException(CHAT_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    if (participant.counterpartUserId === null || !canSendInOrder(participant.status, true)) {
      throw new ConflictException(sendRefusalMessage(participant.status));
    }

    return true;
  }
}
