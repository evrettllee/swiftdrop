import { ForbiddenException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { OAuthProvider } from '@/common/enums/oauth-provider.enum';
import type { ReauthOperation } from '@/common/enums/reauth-operation.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Transaction } from '@/database/database.module';
import { userOauthAccounts } from '@/database/schema';
import {
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MESSAGES,
} from '@/modules/auth/constants/oauth-link.constants';
import type { ReauthService } from '@/modules/auth/services/reauth.service';
import type { AuthenticatedRequest } from '@/modules/auth/types/auth.types';
import { PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ProfileUserRecord } from '../types/profile.types';
import { lockActiveProfileUser } from './profile-queries';

export async function verifyClientIdentityInTx(
  tx: Transaction,
  deps: { reauthService: ReauthService },
  userId: number,
  _currentPassword: string | undefined,
  request: AuthenticatedRequest,
  operation: ReauthOperation,
): Promise<ProfileUserRecord> {
  const user = await lockActiveProfileUser(tx, userId);
  if (user.roleName !== ROLE.CLIENT) {
    throw new ForbiddenException({
      code: OAUTH_LINK_ERROR_CODES.INELIGIBLE_ROLE,
      message: OAUTH_LINK_MESSAGES.INELIGIBLE_ROLE,
    });
  }
  if (user.emailVerifiedAt === null) {
    throw new ForbiddenException({
      code: OAUTH_LINK_ERROR_CODES.EMAIL_NOT_VERIFIED,
      message: OAUTH_LINK_MESSAGES.EMAIL_NOT_VERIFIED,
    });
  }
  const consumed = await deps.reauthService.consumeGrantInTx(tx, {
    userId: user.userId,
    sourceEmail: user.email,
    request,
    operation,
  });
  if (!consumed) {
    throw new ForbiddenException(PROFILE_MESSAGES.REAUTH_REQUIRED);
  }
  return user;
}

export async function findLinkedOAuthProviders(
  tx: Transaction,
  userId: number,
): Promise<OAuthProvider[]> {
  const rows = await tx
    .select({ provider: userOauthAccounts.provider })
    .from(userOauthAccounts)
    .where(eq(userOauthAccounts.userId, userId));
  return rows.map((row) => row.provider);
}
