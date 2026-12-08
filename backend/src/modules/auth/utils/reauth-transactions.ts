import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { REAUTH_OPERATION, type ReauthOperation } from '@/common/enums/reauth-operation.enum';
import type { Transaction } from '@/database/database.module';
import { USERS_ERROR_MESSAGES } from '@/modules/users/constants/users.constants';
import { AUTH_ERROR_MESSAGES } from '../constants/access.constants';
import { REAUTH_MESSAGES, REAUTH_TTL_MS } from '../constants/reauth.constants';
import type { ReauthScopeDto } from '../dto/reauth.dto';
import { hashOpaqueToken } from './opaque-token';
import { computeReauthOtpDigest, generateNumericOtp, generateOtpSalt } from './otp';
import {
  hasRecentReauthToken,
  insertReauthChallenge,
  lockLatestUnverifiedReauthChallenge,
} from './reauth-queries';
import {
  hasAnyUserOAuthAccount,
  isEmailClaimedByAnotherActiveUser,
  lockActiveUserForReauth,
  type ReauthUserSnapshot,
} from './reauth-user-queries';

export async function lockEligibleOAuthUser(
  tx: Transaction,
  userId: number,
  authSessionId: string | undefined,
): Promise<{ user: ReauthUserSnapshot; sessionHash: string }> {
  const user = await lockActiveUserForReauth(tx, userId);

  if (!user || user.isBlocked || user.deletedAt !== null) {
    throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
  }
  if (!authSessionId) {
    throw new ForbiddenException(REAUTH_MESSAGES.INVALID_SESSION);
  }
  if (user.passwordHash !== null) {
    throw new BadRequestException(REAUTH_MESSAGES.PASSWORD_ACCOUNT_FORBIDDEN);
  }
  if (user.emailVerifiedAt === null) {
    throw new ForbiddenException(REAUTH_MESSAGES.CURRENT_EMAIL_NOT_VERIFIED);
  }
  if (!(await hasAnyUserOAuthAccount(tx, user.userId))) {
    throw new ForbiddenException(REAUTH_MESSAGES.OAUTH_ACCOUNT_REQUIRED);
  }

  return { user, sessionHash: hashOpaqueToken(authSessionId) };
}

async function resolveChallengeDeadline(
  tx: Transaction,
  params: { user: ReauthUserSnapshot; sessionHash: string; dto: ReauthScopeDto; isResend: boolean },
): Promise<Date> {
  const targetEmail = params.dto.targetEmail ?? null;

  if (params.isResend) {
    const active = await lockLatestUnverifiedReauthChallenge(tx, params.user.userId);
    if (
      !active ||
      active.expiresAt.getTime() <= Date.now() ||
      active.sourceEmail !== params.user.email ||
      active.sessionHash !== params.sessionHash ||
      active.operation !== params.dto.operation ||
      active.targetEmail !== targetEmail
    ) {
      throw new BadRequestException(REAUTH_MESSAGES.NO_ACTIVE_CHALLENGE);
    }

    return active.expiresAt;
  }

  if (params.dto.operation === REAUTH_OPERATION.CHANGE_EMAIL && targetEmail !== null) {
    if (targetEmail === params.user.email) {
      throw new BadRequestException(REAUTH_MESSAGES.EMAIL_UNCHANGED);
    }
    if (await isEmailClaimedByAnotherActiveUser(tx, targetEmail, params.user.userId)) {
      throw new ConflictException(USERS_ERROR_MESSAGES.EMAIL_TAKEN);
    }
  }

  return new Date(Date.now() + REAUTH_TTL_MS);
}

async function saveNewReauthChallenge(
  tx: Transaction,
  params: {
    otpSecret: string;
    user: ReauthUserSnapshot;
    sessionHash: string;
    operation: ReauthOperation;
    targetEmail: string | null;
    expiresAt: Date;
  },
): Promise<string> {
  const code = generateNumericOtp();
  const challengeSalt = generateOtpSalt();
  const otpHash = computeReauthOtpDigest(params.otpSecret, {
    userId: params.user.userId,
    sourceEmail: params.user.email,
    sessionHash: params.sessionHash,
    operation: params.operation,
    targetEmail: params.targetEmail,
    challengeSalt,
    code,
  });

  await insertReauthChallenge(tx, {
    userId: params.user.userId,
    operation: params.operation,
    sourceEmail: params.user.email,
    targetEmail: params.targetEmail,
    sessionHash: params.sessionHash,
    challengeSalt,
    otpHash,
    expiresAt: params.expiresAt,
  });

  return code;
}

export async function issueReauthOtpInTx(
  tx: Transaction,
  params: {
    otpSecret: string;
    userId: number;
    authSessionId: string | undefined;
    dto: ReauthScopeDto;
    isResend: boolean;
  },
) {
  const { user, sessionHash } = await lockEligibleOAuthUser(
    tx,
    params.userId,
    params.authSessionId,
  );
  const expiresAt = await resolveChallengeDeadline(tx, {
    user,
    sessionHash,
    dto: params.dto,
    isResend: params.isResend,
  });

  if (await hasRecentReauthToken(tx, user.userId)) {
    throw new ThrottlerException(REAUTH_MESSAGES.RESEND_COOLDOWN);
  }

  const code = await saveNewReauthChallenge(tx, {
    otpSecret: params.otpSecret,
    user,
    sessionHash,
    operation: params.dto.operation,
    targetEmail: params.dto.targetEmail ?? null,
    expiresAt,
  });

  return {
    recipient: { userId: user.userId, email: user.email, firstName: user.firstName },
    issued: { code, expiresAt },
    operation: params.dto.operation,
  };
}
