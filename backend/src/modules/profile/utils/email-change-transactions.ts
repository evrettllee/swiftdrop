import { BadRequestException, ConflictException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Request } from 'express';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import type { Transaction } from '@/database/database.module';
import {
  EMAIL_VERIFICATION_MESSAGES,
  EMAIL_VERIFICATION_OUTCOME,
} from '@/modules/auth/constants/email-verification.constants';
import type { AuthService } from '@/modules/auth/services/auth.service';
import type { EmailVerificationService } from '@/modules/auth/services/email-verification.service';
import type { PasswordLinksService } from '@/modules/auth/services/password-links.service';
import type { PasswordService } from '@/modules/auth/services/password.service';
import type { ReauthService } from '@/modules/auth/services/reauth.service';
import type { TokensService } from '@/modules/auth/services/tokens.service';
import type { AuthResult } from '@/modules/auth/types/auth.types';
import type { EmailVerificationConfirmOutcome } from '@/modules/auth/types/email-verification.types';
import { USERS_ERROR_MESSAGES } from '@/modules/users/constants/users.constants';
import { PROFILE_MESSAGES } from '../constants/profile.constants';
import type { RequestEmailChangeDto } from '../dto/email-change.dto';
import type { ProfileService } from '../services/profile.service';
import type { ProfileResponse } from '../types/profile.types';
import { verifyRecentIdentityInTx } from './profile-identity-check';
import {
  isEmailClaimedByAnotherActiveUser,
  lockActiveProfileUser,
  readPendingEmailChange,
  updateEmailUniquely,
} from './profile-queries';

export type EmailChangeTxDeps = {
  profileService: ProfileService;
  passwordService: PasswordService;
  reauthService: ReauthService;
  emailVerification: EmailVerificationService;
  passwordLinks: PasswordLinksService;
  tokensService: TokensService;
  authService: AuthService;
};

export type ConfirmEmailChangeOutcome =
  | { kind: 'failed'; outcome: EmailVerificationConfirmOutcome }
  | {
      kind: 'confirmed';
      session: AuthResult;
      profile: ProfileResponse;
      alert: { previousEmail: string; firstName: string } | null;
    };

async function ensureTargetEmailAvailable(
  tx: Transaction,
  deps: EmailChangeTxDeps,
  targetEmail: string,
  userId: number,
): Promise<void> {
  if (await isEmailClaimedByAnotherActiveUser(tx, targetEmail, userId)) {
    throw new ConflictException(USERS_ERROR_MESSAGES.EMAIL_TAKEN);
  }
  if (
    await deps.emailVerification.hasRecentChallenge(
      tx,
      userId,
      EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
    )
  ) {
    throw new ThrottlerException(EMAIL_VERIFICATION_MESSAGES.RESEND_COOLDOWN);
  }
}

export async function issueEmailChangeInTx(
  tx: Transaction,
  deps: EmailChangeTxDeps,
  userId: number,
  dto: RequestEmailChangeDto,
  request: Request,
) {
  const user = await lockActiveProfileUser(tx, userId);
  const usedGrant = await verifyRecentIdentityInTx(tx, deps, user, {
    currentPassword: dto.currentPassword,
    request,
    operation: REAUTH_OPERATION.CHANGE_EMAIL,
    targetEmail: dto.newEmail,
  });

  if (dto.newEmail === user.email) {
    throw new BadRequestException(PROFILE_MESSAGES.EMAIL_UNCHANGED);
  }

  await ensureTargetEmailAvailable(tx, deps, dto.newEmail, userId);
  const otp = await deps.emailVerification.issue(
    tx,
    userId,
    dto.newEmail,
    EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
  );

  return { firstName: user.firstName, otp, usedGrant };
}

export async function resendEmailChangeInTx(
  tx: Transaction,
  deps: EmailChangeTxDeps,
  userId: number,
) {
  const user = await lockActiveProfileUser(tx, userId);
  const pending = await readPendingEmailChange(tx, userId);

  if (!pending) {
    throw new BadRequestException(PROFILE_MESSAGES.NO_PENDING_EMAIL_CHANGE);
  }

  await ensureTargetEmailAvailable(tx, deps, pending.targetEmail, userId);
  const otp = await deps.emailVerification.issue(
    tx,
    userId,
    pending.targetEmail,
    EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
    new Date(pending.expiresAt),
  );

  return { firstName: user.firstName, targetEmail: pending.targetEmail, otp };
}

export async function confirmEmailChangeInTx(
  tx: Transaction,
  deps: EmailChangeTxDeps,
  userId: number,
  code: string,
): Promise<ConfirmEmailChangeOutcome> {
  const user = await lockActiveProfileUser(tx, userId);
  const { outcome, targetEmail } = await deps.emailVerification.confirmEmailChangeOtpInTx(
    tx,
    userId,
    code,
  );

  if (outcome.kind !== EMAIL_VERIFICATION_OUTCOME.VERIFIED || targetEmail === null) {
    return { kind: 'failed', outcome };
  }
  if (targetEmail === user.email) {
    throw new BadRequestException(PROFILE_MESSAGES.EMAIL_UNCHANGED);
  }

  const updatedRow = await updateEmailUniquely(tx, userId, targetEmail, new Date());
  await deps.emailVerification.invalidateAll(tx, userId);
  await deps.passwordLinks.invalidateAll(tx, userId);
  const sessionsValidAfter = await deps.tokensService.endAllSessions(userId, tx);
  const updatedRecord = { ...updatedRow, roleName: user.roleName, sessionsValidAfter };

  return {
    kind: 'confirmed',
    session: await deps.authService.issueFreshSession(updatedRecord, user.roleName, tx),
    profile: await deps.profileService.assembleProfile(tx, updatedRecord),
    alert:
      user.emailVerifiedAt !== null
        ? { previousEmail: user.email, firstName: user.firstName }
        : null,
  };
}
