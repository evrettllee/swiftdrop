import type { OAuthStateVerification } from '../services/oauth-state.service';
import type { Request } from 'express';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import type { RoleName } from '@/common/enums/role.enum';

export type AccessTokenPayload = {
  sub: string;
  role: RoleName;
  sid?: string;
};

export type IssuedAccessTokenPayload = AccessTokenPayload & { iat?: number };

export type AuthUser = {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: RoleName;
  emailVerified: boolean;
  avatarUrl: string | null;
};

export type AuthResult = {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
};

export type AuthResponse = Pick<AuthResult, 'user'>;

export type OAuthProfile = {
  provider: OAuthProvider;
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
};

export type OAuthRequest = Request & {
  user: OAuthProfile;
  oauthStateIntent?: OAuthStateVerification;
};

export type AuthenticatedRequest = Request & {
  authSessionId?: string;
};
