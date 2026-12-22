import type { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import { ENV_KEYS } from '@/config/env.constants';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { mailFailureOf } from '@/integrations/mail/utils/mail-failure';
import { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { buildReauthOtpMail } from '../mail/reauth-otp.mail';
import { clearFailedLinkOtpChallenge, type IssuedLinkOtp } from './oauth-link-otp';
import type { Database } from '@/database/database.module';

export async function deliverLinkOtpOrClear(
  deps: {
    db: Database;
    mail: MailGateway;
    failures: ServiceFailuresService;
    config: ConfigService;
    logger: Logger;
  },
  issued: IssuedLinkOtp,
): Promise<boolean> {
  try {
    await sendOAuthLinkOtpMail(
      deps,
      { email: issued.user.email, firstName: issued.user.firstName },
      issued.code,
      issued.expiresAt,
    );
    return true;
  } catch {
    await clearFailedLinkOtpChallenge(deps.db, issued.linkRequestId, issued.otpHash);
    return false;
  }
}

export async function sendOAuthLinkOtpMail(
  deps: {
    mail: MailGateway;
    failures: ServiceFailuresService;
    config: ConfigService;
    logger: Logger;
  },
  recipient: { email: string; firstName: string },
  code: string,
  expiresAt: Date,
): Promise<void> {
  const message = buildReauthOtpMail({
    to: recipient.email,
    firstName: recipient.firstName,
    operation: REAUTH_OPERATION.LINK_OAUTH,
    code,
    expiresAt,
    appUrl: deps.config.get<string>(ENV_KEYS.APP_URL),
  });

  try {
    await deps.mail.send(message);
  } catch (error) {
    const failure = mailFailureOf(error);
    deps.logger.error(`OAuth link OTP mail failed: ${failure.message}`);
    void deps.failures.record(SERVICE_NAME.MAIL, failure.code, failure.message);
    throw error;
  }
}
