import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EMAIL_VERIFICATION_PURPOSE,
  type EmailVerificationPurpose,
} from '@/common/enums/email-verification-purpose.enum';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { mailFailureOf } from '@/integrations/mail/utils/mail-failure';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import {
  EMAIL_VERIFICATION_LOG_MESSAGES as LOG,
  EMAIL_VERIFICATION_MESSAGES,
  EMAIL_VERIFICATION_TTL_MS,
} from '../constants/email-verification.constants';
import { buildEmailVerificationMail } from '../mail/email-verification.mail';
import type {
  EmailVerificationConfirmResult,
  EmailVerificationRecipient,
  EmailVerificationResendResult,
  IssuedEmailVerification,
} from '../types/email-verification.types';
import { emailVerificationError } from '../utils/email-verification-error';
import {
  insertVerificationChallenge,
  invalidateVerificationTokens,
} from '../utils/email-verification-queries';
import {
  confirmVerificationInTx,
  lockEligibleResendRecipient,
} from '../utils/email-verification-transactions';
import { computeOtpDigest, generateNumericOtp, generateOtpSalt } from '../utils/otp';

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly mail: MailGateway,
    private readonly config: ConfigService,
    private readonly failures: ServiceFailuresService,
  ) {}

  async issue(
    tx: Transaction,
    userId: number,
    targetEmail: string,
    purpose: EmailVerificationPurpose = EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
  ): Promise<IssuedEmailVerification> {
    const code = generateNumericOtp();
    const challengeSalt = generateOtpSalt();
    const expiresAt = new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS);
    const tokenHash = computeOtpDigest(this.getOtpSecret(), {
      userId,
      purpose,
      targetEmail,
      challengeSalt,
      code,
    });

    await insertVerificationChallenge(tx, {
      userId,
      purpose,
      targetEmail,
      challengeSalt,
      tokenHash,
      expiresAt,
    });
    this.logger.log(`${LOG.ISSUED}: user ${userId}, ${purpose}`);

    return { code, expiresAt };
  }

  async deliverBestEffort(
    recipient: EmailVerificationRecipient,
    issued: IssuedEmailVerification,
  ): Promise<void> {
    try {
      await this.sendVerificationMail(recipient, issued);
    } catch (error) {
      await this.recordMailFailure(recipient.userId, error);
    }
  }

  async resend(userId: number): Promise<EmailVerificationResendResult> {
    const issued = await this.db.transaction(async (tx) => {
      const recipient = await lockEligibleResendRecipient(tx, userId);
      const challenge = await this.issue(tx, userId, recipient.email);

      return { recipient, challenge };
    });

    try {
      await this.sendVerificationMail(issued.recipient, issued.challenge);
    } catch (error) {
      await this.recordMailFailure(userId, error);
      throw new ServiceUnavailableException(EMAIL_VERIFICATION_MESSAGES.DELIVERY_FAILED);
    }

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

    return {
      message: EMAIL_VERIFICATION_MESSAGES.VERIFIED_SUCCESS,
      emailVerified: true,
    };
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

  private async sendVerificationMail(
    recipient: EmailVerificationRecipient,
    issued: IssuedEmailVerification,
  ): Promise<void> {
    await this.mail.send(
      buildEmailVerificationMail({
        to: recipient.email,
        firstName: recipient.firstName,
        code: issued.code,
        expiresAt: issued.expiresAt,
      }),
    );
  }

  private async recordMailFailure(userId: number, error: unknown): Promise<void> {
    const failure = mailFailureOf(error);

    this.logger.error(`${LOG.MAIL_FAILED}: user ${userId}, ${failure.message}`);
    await this.failures.record(SERVICE_NAME.MAIL, failure.code, failure.message);
  }
}
