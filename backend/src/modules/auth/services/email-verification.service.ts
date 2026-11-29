import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EMAIL_VERIFICATION_PURPOSE,
  type EmailVerificationPurpose,
} from '@/common/enums/email-verification-purpose.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import {
  EMAIL_VERIFICATION_LOG_MESSAGES as LOG,
  EMAIL_VERIFICATION_MESSAGES,
} from '../constants/email-verification.constants';
import {
  deliverOtpMail,
  sendEmailChangeAlertBestEffort,
  type VerificationMailDeps,
} from '../mail/verification-mail.sender';
import type {
  EmailVerificationConfirmOutcome,
  EmailVerificationConfirmResult,
  EmailVerificationRecipient,
  EmailVerificationResendResult,
  IssuedEmailVerification,
} from '../types/email-verification.types';
import { emailVerificationError } from '../utils/email-verification-error';
import { issueOtpChallenge } from '../utils/email-verification-issue';
import {
  hasRecentVerificationToken,
  invalidateVerificationTokens,
} from '../utils/email-verification-queries';
import {
  confirmPurposeChallengeInTx,
  confirmVerificationInTx,
  lockEligibleResendRecipient,
} from '../utils/email-verification-transactions';

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);
  private readonly mailDeps: VerificationMailDeps;

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly mail: MailGateway,
    private readonly config: ConfigService,
    private readonly failures: ServiceFailuresService,
  ) {
    this.mailDeps = { mail: this.mail, failures: this.failures, logger: this.logger };
  }

  async issue(
    tx: Transaction,
    userId: number,
    targetEmail: string,
    purpose: EmailVerificationPurpose = EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
    expiresAt?: Date,
  ): Promise<IssuedEmailVerification> {
    const issued = await issueOtpChallenge(tx, {
      otpSecret: this.getOtpSecret(),
      userId,
      targetEmail,
      purpose,
      expiresAt,
    });
    this.logger.log(`${LOG.ISSUED}: user ${userId}, ${purpose}`);

    return issued;
  }

  hasRecentChallenge(
    tx: Transaction,
    userId: number,
    purpose: EmailVerificationPurpose,
  ): Promise<boolean> {
    return hasRecentVerificationToken(tx, userId, purpose);
  }

  deliverBestEffort(
    recipient: EmailVerificationRecipient,
    issued: IssuedEmailVerification,
  ): Promise<void> {
    return deliverOtpMail(
      this.mailDeps,
      recipient,
      issued,
      EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
      false,
    );
  }

  deliverOtpOrThrow(
    recipient: EmailVerificationRecipient,
    issued: IssuedEmailVerification,
    purpose: EmailVerificationPurpose,
  ): Promise<void> {
    return deliverOtpMail(this.mailDeps, recipient, issued, purpose, true);
  }

  deliverEmailChangeSecurityAlert(
    userId: number,
    previousEmail: string,
    firstName: string,
  ): Promise<void> {
    return sendEmailChangeAlertBestEffort(this.mailDeps, userId, previousEmail, firstName);
  }

  async resend(userId: number): Promise<EmailVerificationResendResult> {
    const issued = await this.db.transaction(async (tx) => {
      const recipient = await lockEligibleResendRecipient(tx, userId);

      return { recipient, challenge: await this.issue(tx, userId, recipient.email) };
    });

    await this.deliverOtpOrThrow(
      issued.recipient,
      issued.challenge,
      EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
    );

    return { message: EMAIL_VERIFICATION_MESSAGES.RESEND_SUCCESS };
  }

  async confirm(userId: number, code: string): Promise<EmailVerificationConfirmResult> {
    const otpSecret = this.getOtpSecret();
    const outcome = await this.db.transaction((tx) =>
      confirmVerificationInTx(tx, { userId, code, otpSecret }),
    );
    const error = emailVerificationError(outcome);

    if (error) {
      this.logger.log(`${LOG.REJECTED}: user ${userId}, ${outcome.kind}`);
      throw error;
    }

    this.logger.log(`${LOG.CONFIRMED}: user ${userId}`);

    return { message: EMAIL_VERIFICATION_MESSAGES.VERIFIED_SUCCESS, emailVerified: true };
  }

  confirmEmailChangeOtpInTx(
    tx: Transaction,
    userId: number,
    code: string,
  ): Promise<{ outcome: EmailVerificationConfirmOutcome; targetEmail: string | null }> {
    return confirmPurposeChallengeInTx(tx, {
      userId,
      purpose: EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL,
      code,
      otpSecret: this.getOtpSecret(),
    });
  }

  invalidateAll(
    tx: Transaction,
    userId: number,
    purpose?: EmailVerificationPurpose,
  ): Promise<void> {
    return invalidateVerificationTokens(tx, userId, purpose);
  }

  private getOtpSecret(): string {
    return this.config.getOrThrow<string>(ENV_KEYS.OTP_HMAC_SECRET);
  }
}
