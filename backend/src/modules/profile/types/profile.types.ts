import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import type { RoleName } from '@/common/enums/role.enum';
import type { UserWithRole } from '@/modules/users/types/users.types';

export type ProfilePendingEmailChange = {
  targetEmail: string;
  expiresAt: string;
};

export type ProfileResponse = {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: RoleName;
  avatarUrl: string | null;
  emailVerified: boolean;
  hasPassword: boolean;
  oauthProviders: OAuthProvider[];
  pendingEmailChange: ProfilePendingEmailChange | null;
  createdAt: string;
  lastLoginAt: string | null;
};

export type ProfileActionMessageResponse = {
  message: string;
};

export type ProfileEmailChangePendingResponse = {
  message: string;
  pendingEmailChange: ProfilePendingEmailChange | null;
};

export type ProfileUserRecord = UserWithRole;
