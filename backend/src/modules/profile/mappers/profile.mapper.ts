import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import { buildOwnAvatarUrl } from '@/modules/users/utils/avatar-url';
import type {
  ProfilePendingEmailChange,
  ProfileResponse,
  ProfileUserRecord,
} from '../types/profile.types';

export function toProfileResponse(
  user: ProfileUserRecord,
  oauthProviders: OAuthProvider[],
  pendingEmailChange: ProfilePendingEmailChange | null,
): ProfileResponse {
  return {
    userId: user.userId,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone,
    role: user.roleName,
    avatarUrl: buildOwnAvatarUrl(user.avatarUpdatedAt),
    emailVerified: user.emailVerifiedAt !== null,
    hasPassword: user.passwordHash !== null,
    oauthProviders,
    pendingEmailChange,
    createdAt: user.createdAt.toISOString(),
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  };
}
