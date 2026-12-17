import { APP_TIME_ZONE } from '@/common/constants/time.constants';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { formatWallDateTime, wallClock } from '@/common/utils/wall-clock';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import type { MailMessage } from '@/integrations/mail/types/mail.types';
import { EMAIL_VERIFICATION_TTL_MINUTES } from '../constants/email-verification.constants';
import { AUTH_MAIL_TEXTS as TEXTS, EMAIL_ASSET_FILES } from '../constants/mail.constants';
import type { EmailVerificationMailInput } from '../types/mail.types';
import { renderOtpMailBody } from './otp-mail.layout';

export function buildEmailVerificationMail(input: EmailVerificationMailInput): MailMessage {
  const isEmailChange = input.purpose === EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL;
  const textBlock = isEmailChange ? TEXTS.EMAIL_CHANGE : TEXTS.EMAIL_VERIFICATION;
  const kind = isEmailChange ? MAIL_KIND.EMAIL_CHANGE : MAIL_KIND.EMAIL_VERIFICATION;
  const illustration = isEmailChange
    ? EMAIL_ASSET_FILES.MAIL_CHANGE
    : EMAIL_ASSET_FILES.MAIL_VERIFY;
  const formattedExpiry = formatWallDateTime(wallClock(input.expiresAt, APP_TIME_ZONE));
  const body = renderOtpMailBody({
    subject: textBlock.SUBJECT,
    preheader: textBlock.PREHEADER,
    illustration,
    appUrl: input.appUrl,
    heading: textBlock.HEADING,
    greeting: TEXTS.GREETING(input.firstName),
    intro: textBlock.INTRO,
    code: input.code,
    expiry: textBlock.EXPIRY(formattedExpiry, EMAIL_VERIFICATION_TTL_MINUTES),
    outro: textBlock.OUTRO,
  });

  return { kind, to: input.to, subject: textBlock.SUBJECT, ...body };
}
