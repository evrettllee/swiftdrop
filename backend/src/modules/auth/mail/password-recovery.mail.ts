import { APP_TIME_ZONE } from '@/common/constants/time.constants';
import { formatWallDateTime, wallClock } from '@/common/utils/wall-clock';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import type { MailMessage } from '@/integrations/mail/types/mail.types';
import { AUTH_MAIL_TEXTS, EMAIL_ASSET_FILES } from '../constants/mail.constants';
import { PASSWORD_RECOVERY_TTL_MINUTES } from '../constants/password-links.constants';
import type { PasswordRecoveryMailInput } from '../types/mail.types';
import { buildSetPasswordMail } from './set-password.mail';

const TEXTS = AUTH_MAIL_TEXTS.PASSWORD_RECOVERY;

export function buildPasswordRecoveryMail(input: PasswordRecoveryMailInput): MailMessage {
  const formattedExpiry = formatWallDateTime(wallClock(input.expiresAt, APP_TIME_ZONE));

  return buildSetPasswordMail({
    kind: MAIL_KIND.PASSWORD_RECOVERY,
    to: input.to,
    subject: TEXTS.SUBJECT,
    illustration: EMAIL_ASSET_FILES.LOCK_RECOVERY,
    appUrl: input.appUrl,
    heading: TEXTS.HEADING,
    preheader: TEXTS.PREHEADER,
    firstName: input.firstName,
    intro: TEXTS.INTRO,
    action: TEXTS.ACTION,
    link: input.link,
    expiresAt: input.expiresAt,
    buttonText: TEXTS.BUTTON,
    expiryText: TEXTS.EXPIRY(formattedExpiry, PASSWORD_RECOVERY_TTL_MINUTES),
    outro: TEXTS.OUTRO,
  });
}
