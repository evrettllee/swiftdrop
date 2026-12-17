import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import type { MailMessage } from '@/integrations/mail/types/mail.types';
import { AUTH_MAIL_TEXTS as TEXTS, EMAIL_ASSET_FILES } from '../constants/mail.constants';
import type { EmailChangeSecurityAlertMailInput } from '../types/mail.types';
import { renderEmailDocument, renderSecurityNoticePayload } from './email-shell.layout';
import { joinMailParagraphs } from './set-password.mail';

const TEXT_BLOCK = TEXTS.SECURITY_ALERT_EMAIL_CHANGED;
const SECURITY_INTRO_PADDING_BOTTOM = 16;

export function buildEmailChangeSecurityAlertMail(
  input: EmailChangeSecurityAlertMailInput,
): MailMessage {
  const greeting = TEXTS.GREETING(input.firstName);
  const text = joinMailParagraphs([greeting, TEXT_BLOCK.INTRO, TEXT_BLOCK.OUTRO]);
  const html = renderEmailDocument({
    subject: TEXT_BLOCK.SUBJECT,
    preheader: TEXT_BLOCK.PREHEADER,
    illustration: EMAIL_ASSET_FILES.SHIELD_ALERT_STATIC,
    appUrl: input.appUrl,
    heading: TEXT_BLOCK.HEADING,
    greeting,
    intro: TEXT_BLOCK.INTRO,
    introPaddingBottom: SECURITY_INTRO_PADDING_BOTTOM,
    payloadHtml: renderSecurityNoticePayload(TEXT_BLOCK.OUTRO),
  });

  return {
    kind: MAIL_KIND.SECURITY_ALERT,
    to: input.to,
    subject: TEXT_BLOCK.SUBJECT,
    text,
    html,
  };
}
