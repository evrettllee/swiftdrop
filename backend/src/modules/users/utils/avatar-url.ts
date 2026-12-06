import { GLOBAL_PREFIX } from '@/common/constants/http.constants';

const PROFILE_AVATAR_ROUTE_PATH = `/${GLOBAL_PREFIX}/profile/avatar`;
const ADMIN_USERS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/admin/users`;
const MANAGER_COURIERS_ROUTE_PREFIX = `/${GLOBAL_PREFIX}/manager/couriers`;
const VERSION_QUERY_PARAM = 'v';

export function buildOwnAvatarUrl(avatarUpdatedAt: Date | null | undefined): string | null {
  return avatarUpdatedAt
    ? `${PROFILE_AVATAR_ROUTE_PATH}?${VERSION_QUERY_PARAM}=${avatarUpdatedAt.getTime()}`
    : null;
}

export function buildAdminAvatarUrl(
  userId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return avatarUpdatedAt
    ? `${ADMIN_USERS_ROUTE_PREFIX}/${userId}/avatar?${VERSION_QUERY_PARAM}=${avatarUpdatedAt.getTime()}`
    : null;
}

export function buildManagerCourierAvatarUrl(
  courierId: number,
  avatarUpdatedAt: Date | null | undefined,
): string | null {
  return avatarUpdatedAt
    ? `${MANAGER_COURIERS_ROUTE_PREFIX}/${courierId}/avatar?${VERSION_QUERY_PARAM}=${avatarUpdatedAt.getTime()}`
    : null;
}
