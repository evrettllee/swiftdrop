import { escapeHtml } from '@/common/utils/escape-html';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import type { MailMessage } from '@/integrations/mail/types/mail.types';
import { AUTH_MAIL_STYLE as STYLE, AUTH_MAIL_TEXTS as TEXTS } from '../constants/mail.constants';
import type { EmailChangeSecurityAlertMailInput } from '../types/mail.types';

const TEXT_BLOCK = TEXTS.SECURITY_ALERT_EMAIL_CHANGED;
const PARAGRAPH_STYLE = `margin:0 0 16px;font-size:16px;line-height:24px;color:${STYLE.TEXT}`;

function paragraph(text: string): string {
  return `<p style="${PARAGRAPH_STYLE}">${escapeHtml(text)}</p>`;
}

export function buildEmailChangeSecurityAlertMail(
  input: EmailChangeSecurityAlertMailInput,
): MailMessage {
  const greeting = TEXTS.GREETING(input.firstName);
  const text = [greeting, TEXT_BLOCK.INTRO, TEXT_BLOCK.OUTRO].join('\n\n');
  const html = [
    '<!doctype html>',
    `<html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(TEXT_BLOCK.SUBJECT)}</title></head>`,
    `<body style="margin:0;padding:24px 16px;background:${STYLE.PAGE_BACKGROUND};font-family:${STYLE.FONT_FAMILY}">`,
    `<div style="max-width:480px;margin:0 auto;padding:24px;background:${STYLE.CARD_BACKGROUND};border:1px solid ${STYLE.CARD_BORDER};border-radius:12px">`,
    paragraph(greeting),
    paragraph(TEXT_BLOCK.INTRO),
    paragraph(TEXT_BLOCK.OUTRO),
    '</div></body></html>',
  ].join('');

  return {
    kind: MAIL_KIND.SECURITY_ALERT,
    to: input.to,
    subject: TEXT_BLOCK.SUBJECT,
    text,
    html,
  };
}
