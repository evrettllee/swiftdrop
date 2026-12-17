import { APP_TIME_ZONE } from '@/common/constants/time.constants';
import { formatWallDateTime, wallClock } from '@/common/utils/wall-clock';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import type { MailMessage } from '@/integrations/mail/types/mail.types';
import {
  AUTH_MAIL_TEXTS as TEXTS,
  EMAIL_ASSET_FILES,
  IDENTITY_VERIFICATION_OPERATION_LABELS,
} from '../constants/mail.constants';
import { REAUTH_TTL_MINUTES } from '../constants/reauth.constants';
import type { ReauthMailInput } from '../types/mail.types';
import { renderOtpMailBody } from './otp-mail.layout';

export function buildReauthOtpMail(input: ReauthMailInput): MailMessage {
  const textBlock = TEXTS.IDENTITY_VERIFICATION;
  const formattedExpiry = formatWallDateTime(wallClock(input.expiresAt, APP_TIME_ZONE));
  const body = renderOtpMailBody({
    subject: textBlock.SUBJECT,
    preheader: textBlock.PREHEADER,
    illustration: EMAIL_ASSET_FILES.SHIELD_REAUTH,
    appUrl: input.appUrl,
    heading: textBlock.HEADING,
    greeting: TEXTS.GREETING(input.firstName),
    intro: textBlock.INTRO(IDENTITY_VERIFICATION_OPERATION_LABELS[input.operation]),
    code: input.code,
    expiry: textBlock.EXPIRY(formattedExpiry, REAUTH_TTL_MINUTES),
    outro: textBlock.OUTRO,
  });

  return {
    kind: MAIL_KIND.IDENTITY_VERIFICATION,
    to: input.to,
    subject: textBlock.SUBJECT,
    ...body,
  };
}
