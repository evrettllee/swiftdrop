import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { NOTIFICATION_EVENT_TYPE } from '@/common/enums/notification-event-type.enum';
import type { Database, Transaction } from '@/database/database.module';
import { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { PublishedNotification } from '@/modules/notifications/types/notifications.types';
import { buildSecurityNotificationInput } from '@/modules/notifications/utils/security-notification';
import { EMAIL_VERIFICATION_OUTCOME } from '../constants/email-verification.constants';
import type {
  EmailVerificationConfirmOutcome,
  IssuedEmailVerification,
} from '../types/email-verification.types';
import {
  confirmVerificationInTx,
  lockEligibleResendRecipient,
} from './email-verification-transactions';

export async function issueResendChallengeTransaction(
  db: Database,
  userId: number,
  issue: (tx: Transaction, userId: number, email: string) => Promise<IssuedEmailVerification>,
) {
  return db.transaction(async (tx) => {
    const recipient = await lockEligibleResendRecipient(tx, userId);

    return {
      recipient,
      challenge: await issue(tx, userId, recipient.email),
      purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
    };
  });
}

export function confirmEmailVerificationTransaction(
  db: Database,
  notifications: NotificationsService,
  params: { userId: number; code: string; otpSecret: string },
): Promise<{
  outcome: EmailVerificationConfirmOutcome;
  pendingNotifications: PublishedNotification[];
}> {
  return db.transaction(async (tx) => {
    const outcome = await confirmVerificationInTx(tx, params);
    const pendingNotifications =
      outcome.kind === EMAIL_VERIFICATION_OUTCOME.VERIFIED
        ? await notifications.createInTx(
            tx,
            buildSecurityNotificationInput(
              params.userId,
              NOTIFICATION_EVENT_TYPE.SECURITY_EMAIL_VERIFIED,
            ),
          )
        : [];

    return { outcome, pendingNotifications };
  });
}
