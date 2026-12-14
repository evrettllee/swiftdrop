import { ServiceUnavailableException, type Logger } from '@nestjs/common';
import type { EmailVerificationPurpose } from '@/common/enums/email-verification-purpose.enum';
import type { ReauthOperation } from '@/common/enums/reauth-operation.enum';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import type { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { mailFailureOf } from '@/integrations/mail/utils/mail-failure';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import {
  EMAIL_VERIFICATION_LOG_MESSAGES as LOG,
  EMAIL_VERIFICATION_MESSAGES,
} from '../constants/email-verification.constants';
import { REAUTH_MESSAGES } from '../constants/reauth.constants';
import type {
  EmailVerificationRecipient,
  IssuedEmailVerification,
} from '../types/email-verification.types';
import { buildEmailChangeSecurityAlertMail } from './email-change-security-alert.mail';
import { buildEmailVerificationMail } from './email-verification.mail';
import { buildReauthOtpMail } from './reauth-otp.mail';

export type VerificationMailDeps = {
  mail: MailGateway;
  failures: ServiceFailuresService;
  logger: Logger;
  appUrl?: string;
};

export async function recordVerificationMailFailure(
  deps: VerificationMailDeps,
  userId: number,
  error: unknown,
  logPrefix: string = LOG.MAIL_FAILED,
): Promise<void> {
  const failure = mailFailureOf(error);

  deps.logger.error(`${logPrefix}: user ${userId}, ${failure.message}`);
  await deps.failures.record(SERVICE_NAME.MAIL, failure.code, failure.message);
}

export async function deliverOtpMail(
  deps: VerificationMailDeps,
  recipient: EmailVerificationRecipient,
  issued: IssuedEmailVerification,
  purpose: EmailVerificationPurpose,
  throwOnFailure: boolean,
): Promise<void> {
  try {
    await deps.mail.send(
      buildEmailVerificationMail({
        to: recipient.email,
        firstName: recipient.firstName,
        code: issued.code,
        expiresAt: issued.expiresAt,
        purpose,
        appUrl: deps.appUrl,
      }),
    );
  } catch (error) {
    await recordVerificationMailFailure(deps, recipient.userId, error);
    if (throwOnFailure) {
      throw new ServiceUnavailableException(EMAIL_VERIFICATION_MESSAGES.DELIVERY_FAILED);
    }
  }
}

export async function deliverReauthOtpMail(
  deps: VerificationMailDeps,
  recipient: EmailVerificationRecipient,
  issued: IssuedEmailVerification,
  operation: ReauthOperation,
  logPrefix: string,
): Promise<void> {
  try {
    await deps.mail.send(
      buildReauthOtpMail({
        to: recipient.email,
        firstName: recipient.firstName,
        code: issued.code,
        expiresAt: issued.expiresAt,
        operation,
        appUrl: deps.appUrl,
      }),
    );
  } catch (error) {
    await recordVerificationMailFailure(deps, recipient.userId, error, logPrefix);
    throw new ServiceUnavailableException(REAUTH_MESSAGES.DELIVERY_FAILED);
  }
}

export async function sendEmailChangeAlertBestEffort(
  deps: VerificationMailDeps,
  userId: number,
  previousEmail: string,
  firstName: string,
): Promise<void> {
  try {
    await deps.mail.send(
      buildEmailChangeSecurityAlertMail({ to: previousEmail, firstName, appUrl: deps.appUrl }),
    );
  } catch (error) {
    await recordVerificationMailFailure(deps, userId, error);
  }
}
