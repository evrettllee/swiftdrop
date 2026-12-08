import type { RoleName } from '@/common/enums/role.enum';
import type { UserWithAvatar } from '@/modules/users/types/users.types';
import { buildOwnAvatarUrl } from '@/modules/users/utils/avatar-url';
import type { AuthUser } from '../types/auth.types';

export function toAuthUser(user: UserWithAvatar, role: RoleName): AuthUser {
  return {
    userId: user.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    role,
    emailVerified: user.emailVerifiedAt !== null,
    avatarUrl: buildOwnAvatarUrl(user.avatarUpdatedAt),
  };
}
