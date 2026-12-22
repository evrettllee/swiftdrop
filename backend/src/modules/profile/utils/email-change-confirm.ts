import { BadRequestException } from '@nestjs/common';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import type { Transaction } from '@/database/database.module';
import { EMAIL_VERIFICATION_OUTCOME } from '@/modules/auth/constants/email-verification.constants';
import { invalidateUserOAuthLinkRequests } from '@/modules/auth/utils/oauth-link-transactions';
import type { AuthResult } from '@/modules/auth/types/auth.types';
import type { EmailVerificationConfirmOutcome } from '@/modules/auth/types/email-verification.types';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { buildSecurityNotificationInput } from '@/modules/notifications/utils/security-notification';
import { PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ProfileResponse } from '../types/profile.types';
import type { EmailChangeTxDeps } from './email-change-transactions';
import { lockActiveProfileUser, updateEmailUniquely } from './profile-queries';

export type ConfirmEmailChangeOutcome =
  | { kind: 'failed'; outcome: EmailVerificationConfirmOutcome }
  | {
      kind: 'confirmed';
      session: AuthResult;
      profile: ProfileResponse;
      alert: { previousEmail: string; firstName: string } | null;
      pendingNotifications: PublishedNotification[];
    };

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
  await invalidateUserOAuthLinkRequests(tx, userId);
  const sessionsValidAfter = await deps.tokensService.endAllSessions(userId, tx);
  const updatedRecord = {
    ...updatedRow,
    roleName: user.roleName,
    sessionsValidAfter,
    avatarUpdatedAt: user.avatarUpdatedAt ?? null,
  };
  const pendingNotifications = await deps.notifications.createInTx(
    tx,
    buildSecurityNotificationInput(userId, NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_CHANGED),
  );
  const alert =
    user.emailVerifiedAt !== null ? { previousEmail: user.email, firstName: user.firstName } : null;

  return {
    kind: 'confirmed',
    session: await deps.authService.issueFreshSession(updatedRecord, user.roleName, tx),
    profile: await deps.profileService.assembleProfile(tx, updatedRecord),
    alert,
    pendingNotifications,
  };
}
