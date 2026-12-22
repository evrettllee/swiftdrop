import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { COURIER_ACTIVE_ORDER_STATUSES } from '@/common/constants/orders.constants';
import { courierActiveOrder } from '@/common/database/courier-active-order';
import { findOpenOrderTicket } from '@/common/database/order-support-ticket';
import { parcelColumns } from '@/common/database/parcel-columns';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { orders, packages, roles, userAvatars, users } from '@/database/schema';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import {
  addressPointColumns,
  aliasOrderAddresses,
} from '@/modules/orders/utils/order-address-columns';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { DELIVERIES_ERROR_MESSAGES } from '../constants/deliveries.constants';
import { toCourierOrder } from '../mappers/courier-order.mapper';
import type { CourierOrder, CurrentCourierOrderView } from '../types/deliveries.types';

@Injectable()
export class CourierOrderViewsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly userAvatars: UserAvatarsService,
  ) {}

  findActive(courierProfileId: number): Promise<CourierOrder | null> {
    return this.findOne(courierActiveOrder(courierProfileId));
  }

  async findCurrent(
    courierProfileId: number,
    userId: number,
  ): Promise<CurrentCourierOrderView | null> {
    const order = await this.findActive(courierProfileId);

    if (order === null) {
      return null;
    }

    return { ...order, supportTicket: await findOpenOrderTicket(this.db, userId, order.orderId) };
  }

  async getOfCourier(orderId: number, courierProfileId: number): Promise<CourierOrder> {
    const order = await this.findOne(
      and(eq(orders.orderId, orderId), eq(orders.courierId, courierProfileId)),
    );

    if (!order) {
      throw new NotFoundException(DELIVERIES_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    return order;
  }

  async getSenderAvatarStream(
    courierProfileId: number,
    orderId: number,
  ): Promise<PrivateImageStream> {
    const [row] = await this.db
      .select({ objectKey: userAvatars.objectKey })
      .from(orders)
      .innerJoin(users, eq(users.userId, orders.clientId))
      .innerJoin(roles, eq(roles.roleId, users.roleId))
      .innerJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .where(
        and(
          eq(orders.orderId, orderId),
          eq(orders.courierId, courierProfileId),
          inArray(orders.status, [...COURIER_ACTIVE_ORDER_STATUSES]),
          eq(roles.name, ROLE.CLIENT),
          eq(users.isBlocked, false),
          isNull(users.deletedAt),
        ),
      )
      .limit(SINGLE_ROW_LIMIT);

    if (!row) {
      throw new NotFoundException(DELIVERIES_ERROR_MESSAGES.AVATAR_NOT_FOUND);
    }

    return this.userAvatars.streamByObjectKey(row.objectKey);
  }

  private async findOne(condition: SQL | undefined): Promise<CourierOrder | null> {
    const { pickup, delivery } = aliasOrderAddresses();
    const [row] = await this.db
      .select({
        orderId: orders.orderId,
        status: orders.status,
        pickup: addressPointColumns(pickup),
        delivery: addressPointColumns(delivery),
        sender: {
          firstName: users.firstName,
          lastName: users.lastName,
          phone: users.phone,
          role: roles.name,
          isBlocked: users.isBlocked,
          deletedAt: users.deletedAt,
          avatarUpdatedAt: userAvatars.updatedAt,
        },
        recipient: { name: orders.recipientName, phone: orders.recipientPhone },
        parcel: parcelColumns(),
        distanceKm: orders.distanceKm,
      })
      .from(orders)
      .innerJoin(pickup, eq(pickup.addressId, orders.pickupAddressId))
      .innerJoin(delivery, eq(delivery.addressId, orders.deliveryAddressId))
      .innerJoin(users, eq(users.userId, orders.clientId))
      .innerJoin(roles, eq(roles.roleId, users.roleId))
      .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .innerJoin(packages, eq(packages.orderId, orders.orderId))
      .where(condition)
      .limit(SINGLE_ROW_LIMIT);

    return row ? toCourierOrder(row) : null;
  }
}
