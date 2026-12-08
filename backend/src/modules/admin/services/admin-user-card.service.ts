import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EMPTY_COURIER_RATING, findCourierRatingSummary } from '@/common/database/courier-ratings';
import { ADMIN_ACTION, type AdminAction } from '@/common/enums/admin-action.enum';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { ROLE } from '@/common/enums/role.enum';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { buildAdminAvatarUrl } from '@/modules/users/utils/avatar-url';
import {
  MANAGED_ROLES,
  USER_NOT_FOUND_MESSAGE,
  USER_STATUS,
} from '../constants/admin-users.constants';
import {
  blockOf,
  type CardUser,
  courierOf,
  EMPTY_ORDERS,
  historyEntryOf,
  orderOwner,
  personOf,
} from '../mappers/admin-user-card.mapper';
import type { AdminUserCard, AdminUserOrders } from '../types/admin-users.types';
import {
  countOrders,
  findActiveInvite,
  findActiveOrderId,
  findCardUser,
  findHistory,
  findLatestAction,
  findManagedUserAvatarKey,
  findProviders,
  findRecentOrders,
} from '../utils/admin-user-card-queries';
import { deriveUserStatus } from '../utils/user-status';

@Injectable()
export class AdminUserCardService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly userAvatars: UserAvatarsService,
  ) {}

  async getAvatarStream(userId: number): Promise<PrivateImageStream> {
    const objectKey = await findManagedUserAvatarKey(this.db, userId);

    if (!objectKey) {
      throw new NotFoundException(USER_NOT_FOUND_MESSAGE);
    }

    return this.userAvatars.streamByObjectKey(objectKey);
  }

  async get(userId: number): Promise<AdminUserCard> {
    const user = await findCardUser(this.db, userId);
    const role = MANAGED_ROLES.find((managed) => managed === user?.roleName);

    if (!user || !role) {
      throw new NotFoundException(USER_NOT_FOUND_MESSAGE);
    }

    const status = deriveUserStatus(user);
    const [providers, block, deletion, invite, orderStats, activeOrderId, rating, history] =
      await Promise.all([
        findProviders(this.db, userId),
        this.latestIf(user.isBlocked && user.deletedAt === null, userId, ADMIN_ACTION.USER_BLOCKED),
        this.latestIf(user.deletedAt !== null, userId, ADMIN_ACTION.USER_DELETED),
        status === USER_STATUS.INVITED ? findActiveInvite(this.db, userId) : null,
        this.ordersOf(user),
        user.courierProfileId === null ? null : findActiveOrderId(this.db, user.courierProfileId),
        role === ROLE.COURIER && user.courierProfileId !== null
          ? findCourierRatingSummary(this.db, user.courierProfileId)
          : Promise.resolve(EMPTY_COURIER_RATING),
        findHistory(this.db, userId),
      ]);
    const providerSet = new Set(providers.map((row) => row.provider));

    return {
      userId: user.userId,
      role,
      status,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone,
      avatarUrl: buildAdminAvatarUrl(user.userId, user.avatarUpdatedAt ?? null),
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      login: {
        password: user.hasPassword,
        google: providerSet.has(OAUTH_PROVIDER.GOOGLE),
        yandex: providerSet.has(OAUTH_PROVIDER.YANDEX),
      },
      block: blockOf(block),
      invite,
      deletion: deletion ? { at: deletion.at, by: personOf(deletion) } : null,
      courier: role === ROLE.COURIER ? courierOf(user, orderStats, activeOrderId, rating) : null,
      orders: orderStats,
      history: history.map(historyEntryOf),
    };
  }

  private latestIf(condition: boolean, userId: number, action: AdminAction) {
    return condition ? findLatestAction(this.db, userId, action) : Promise.resolve(null);
  }

  private async ordersOf(user: CardUser): Promise<AdminUserOrders> {
    const owner = orderOwner(user);

    if (owner === null) {
      return EMPTY_ORDERS;
    }

    const isClient = user.roleName === ROLE.CLIENT;
    const [totals, recent] = await Promise.all([
      countOrders(this.db, owner),
      findRecentOrders(this.db, owner),
    ]);

    return {
      ...totals,
      recent: recent.map((row) => ({
        orderId: row.orderId,
        createdAt: row.createdAt,
        from: `${row.fromStreet}, ${row.fromHouse}`,
        to: `${row.toStreet}, ${row.toHouse}`,
        price: isClient ? Number(row.price) : null,
        status: row.status,
      })),
    };
  }
}
