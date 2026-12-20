import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { EMPTY_COURIER_RATING, findCourierRatingSummary } from '@/common/database/courier-ratings';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { courierProfiles, orders, roles, userAvatars, users, vehicles } from '@/database/schema';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import {
  COURIER_CONTACT_STATUSES,
  COURIER_VISIBLE_STATUSES,
  DELIVERIES_ERROR_MESSAGES,
} from '../constants/deliveries.constants';
import { toClientOrderCourier } from '../mappers/client-order-courier.mapper';
import type { ClientOrderCourier } from '../types/deliveries.types';

@Injectable()
export class ClientOrderCourierService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly userAvatars: UserAvatarsService,
  ) {}

  async find(clientId: number, orderId: number): Promise<ClientOrderCourier> {
    const [row] = await this.db
      .select({
        orderId: orders.orderId,
        courierId: orders.courierId,
        status: orders.status,
        otpCode: orders.otpCode,
        firstName: users.firstName,
        lastName: users.lastName,
        phone: sql<
          string | null
        >`CASE WHEN ${inArray(orders.status, [...COURIER_CONTACT_STATUSES])} THEN ${users.phone} END`,
        courierRole: roles.name,
        courierIsBlocked: users.isBlocked,
        courierDeletedAt: users.deletedAt,
        courierAvatarUpdatedAt: userAvatars.updatedAt,
        vehicleType: vehicles.type,
        brand: vehicles.brand,
        model: vehicles.model,
        licensePlate: vehicles.licensePlate,
      })
      .from(orders)
      .leftJoin(courierProfiles, eq(courierProfiles.courierProfileId, orders.courierId))
      .leftJoin(users, eq(users.userId, courierProfiles.userId))
      .leftJoin(roles, eq(roles.roleId, users.roleId))
      .leftJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .leftJoin(vehicles, eq(vehicles.courierProfileId, courierProfiles.courierProfileId))
      .where(and(eq(orders.orderId, orderId), eq(orders.clientId, clientId)))
      .limit(SINGLE_ROW_LIMIT);

    if (!row) {
      throw new NotFoundException(DELIVERIES_ERROR_MESSAGES.ORDER_NOT_FOUND);
    }

    const rating =
      row.courierId === null
        ? EMPTY_COURIER_RATING
        : await findCourierRatingSummary(this.db, row.courierId);

    return toClientOrderCourier(row, rating);
  }

  async getCourierAvatarStream(clientId: number, orderId: number): Promise<PrivateImageStream> {
    const [row] = await this.db
      .select({ objectKey: userAvatars.objectKey })
      .from(orders)
      .innerJoin(courierProfiles, eq(courierProfiles.courierProfileId, orders.courierId))
      .innerJoin(users, eq(users.userId, courierProfiles.userId))
      .innerJoin(roles, eq(roles.roleId, users.roleId))
      .innerJoin(userAvatars, eq(userAvatars.userId, users.userId))
      .where(
        and(
          eq(orders.orderId, orderId),
          eq(orders.clientId, clientId),
          inArray(orders.status, [...COURIER_VISIBLE_STATUSES]),
          eq(roles.name, ROLE.COURIER),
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
}
