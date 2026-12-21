import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { EMPTY_COURIER_RATING, findCourierRatingSummary } from '@/common/database/courier-ratings';
import { findOrderReview } from '@/common/database/order-review';
import { ORDER_NOT_FOUND_MESSAGE } from '@/common/constants/orders.constants';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, roles, userAvatars, users } from '@/database/schema';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { USERS_ERROR_MESSAGES } from '@/modules/users/constants/users.constants';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import type { ManagerOrderDetails } from '../dto/manager-order-details.dto';
import { toManagerOrderDetails } from '../mappers/manager-order-details.mapper';
import {
  findHistory,
  findOffers,
  findSettledPayments,
  findTickets,
} from '../utils/manager-order-related-queries';
import { findOrderRow } from '../utils/manager-order-row-query';

@Injectable()
export class ManagerOrderDetailsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly userAvatars: UserAvatarsService,
  ) {}

  async findOne(orderId: number): Promise<ManagerOrderDetails> {
    const [order, payments, history, offers, tickets, review] = await Promise.all([
      findOrderRow(this.db, orderId),
      findSettledPayments(this.db, orderId),
      findHistory(this.db, orderId),
      findOffers(this.db, orderId),
      findTickets(this.db, orderId),
      findOrderReview(this.db, orderId),
    ]);

    if (!order) {
      throw new NotFoundException(ORDER_NOT_FOUND_MESSAGE);
    }

    const courierRating =
      order.courierId === null
        ? EMPTY_COURIER_RATING
        : await findCourierRatingSummary(this.db, order.courierId);

    return toManagerOrderDetails({
      order,
      payments,
      history,
      offers,
      tickets,
      courierRating,
      review,
    });
  }

  async getClientAvatarStream(orderId: number): Promise<PrivateImageStream> {
    const [row] = await this.db
      .select({ objectKey: userAvatars.objectKey })
      .from(orders)
      .innerJoin(users, eq(users.userId, orders.clientId))
      .innerJoin(roles, eq(roles.roleId, users.roleId))
      .innerJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .where(
        and(
          eq(orders.orderId, orderId),
          eq(roles.name, ROLE.CLIENT),
          eq(users.isBlocked, false),
          isNull(users.deletedAt),
        ),
      )
      .limit(SINGLE_ROW_LIMIT);

    if (!row) {
      throw new NotFoundException(USERS_ERROR_MESSAGES.AVATAR_NOT_FOUND);
    }

    return this.userAvatars.streamByObjectKey(row.objectKey);
  }
}
