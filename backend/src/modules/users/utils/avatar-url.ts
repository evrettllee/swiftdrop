import { GLOBAL_PREFIX } from '@/common/constants/http.constants';

const PROFILE_AVATAR_ROUTE_PATH = `/${GLOBAL_PREFIX}/profile/avatar`;
const ADMIN_USERS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/admin/users`;
const MANAGER_COURIERS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/manager/couriers`;
const MANAGER_ORDERS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/manager/orders`;
const MANAGER_SUPPORT_TICKETS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/manager/support/tickets`;
const CLIENT_ORDERS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/orders`;
const COURIER_ORDERS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/couriers/me/orders`;
const VERSION_QUERY_PARAM = 'v';

function versionedAvatarUrl(path: string, avatarUpdatedAt: Date | null | undefined): string | null {
  return avatarUpdatedAt ? `${path}?${VERSION_QUERY_PARAM}=${avatarUpdatedAt.getTime()}` : null;
}

export function eligibleAvatarUpdatedAt(
  avatarUpdatedAt: Date | null | undefined,
  isBlocked: boolean | null | undefined,
  deletedAt: Date | null | undefined,
  roleMatches = true,
): Date | null {
  return avatarUpdatedAt && roleMatches && isBlocked === false && deletedAt === null
    ? avatarUpdatedAt
    : null;
}

export function buildOwnAvatarUrl(avatarUpdatedAt: Date | null | undefined): string | null {
  return versionedAvatarUrl(PROFILE_AVATAR_ROUTE_PATH, avatarUpdatedAt);
}

export function buildAdminAvatarUrl(
  userId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return versionedAvatarUrl(`${ADMIN_USERS_ROUTE_PREFIX}/${userId}/avatar`, avatarUpdatedAt);
}

export function buildManagerCourierAvatarUrl(
  courierId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return versionedAvatarUrl(
    `${MANAGER_COURIERS_ROUTE_PREFIX}/${courierId}/avatar`,
    avatarUpdatedAt,
  );
}

export function buildClientOrderCourierAvatarUrl(
  orderId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return versionedAvatarUrl(
    `${CLIENT_ORDERS_ROUTE_PREFIX}/${orderId}/courier/avatar`,
    avatarUpdatedAt,
  );
}

export function buildCourierOrderSenderAvatarUrl(
  orderId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return versionedAvatarUrl(
    `${COURIER_ORDERS_ROUTE_PREFIX}/${orderId}/sender/avatar`,
    avatarUpdatedAt,
  );
}

export function buildManagerOrderClientAvatarUrl(
  orderId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return versionedAvatarUrl(
    `${MANAGER_ORDERS_ROUTE_PREFIX}/${orderId}/client/avatar`,
    avatarUpdatedAt,
  );
}

export function buildManagerSupportAuthorAvatarUrl(
  ticketId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return versionedAvatarUrl(
    `${MANAGER_SUPPORT_TICKETS_ROUTE_PREFIX}/${ticketId}/author/avatar`,
    avatarUpdatedAt,
  );
}
