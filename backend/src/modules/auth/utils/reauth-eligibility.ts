import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { REAUTH_OPERATION, type ReauthOperation } from '@/common/enums/reauth-operation.enum';
import type { Transaction } from '@/database/database.module';
import { AUTH_ERROR_MESSAGES } from '../constants/access.constants';
import { REAUTH_MESSAGES } from '../constants/reauth.constants';
import { hashOpaqueToken } from './opaque-token';
import {
  hasAnyUserOAuthAccount,
  lockActiveUserForReauth,
  type ReauthUserSnapshot,
} from './reauth-user-queries';

export async function lockEligibleOAuthUser(
  tx: Transaction,
  userId: number,
  authSessionId: string | undefined,
  operation?: ReauthOperation,
): Promise<{ user: ReauthUserSnapshot; sessionHash: string }> {
  const user = await lockActiveUserForReauth(tx, userId);
  if (!user || user.isBlocked || user.deletedAt !== null) {
    throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
  }
  if (!authSessionId) {
    throw new ForbiddenException(REAUTH_MESSAGES.INVALID_SESSION);
  }
  if (user.emailVerifiedAt === null) {
    throw new ForbiddenException(REAUTH_MESSAGES.CURRENT_EMAIL_NOT_VERIFIED);
  }
  const isOAuthLinkOp =
    operation === REAUTH_OPERATION.LINK_OAUTH || operation === REAUTH_OPERATION.UNLINK_OAUTH;
  if (!isOAuthLinkOp) {
    if (user.passwordHash !== null) {
      throw new BadRequestException(REAUTH_MESSAGES.PASSWORD_ACCOUNT_FORBIDDEN);
    }
    if (!(await hasAnyUserOAuthAccount(tx, user.userId))) {
      throw new ForbiddenException(REAUTH_MESSAGES.OAUTH_ACCOUNT_REQUIRED);
    }
  }
  return { user, sessionHash: hashOpaqueToken(authSessionId) };
}
