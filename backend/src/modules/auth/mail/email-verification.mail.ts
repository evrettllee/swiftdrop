import { APP_TIME_ZONE } from '@/common/constants/time.constants';
import { escapeHtml } from '@/common/utils/escape-html';
import { formatWallDateTime, wallClock } from '@/common/utils/wall-clock';
import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import type { MailMessage } from '@/integrations/mail/types/mail.types';
import { EMAIL_VERIFICATION_TTL_MINUTES } from '../constants/email-verification.constants';
import { AUTH_MAIL_STYLE as STYLE, AUTH_MAIL_TEXTS as TEXTS } from '../constants/mail.constants';
import type { EmailVerificationMailInput } from '../types/mail.types';

const TEXT_BLOCK = TEXTS.EMAIL_VERIFICATION;
const PARAGRAPH_STYLE = `margin:0 0 16px;font-size:16px;line-height:24px;color:${STYLE.TEXT}`;
const CODE_STYLE = [
  'display:inline-block',
  `background:${STYLE.PAGE_BACKGROUND}`,
  `border:1px solid ${STYLE.CARD_BORDER}`,
  `border-radius:${STYLE.BUTTON_RADIUS}`,
  'padding:12px 20px',
  `color:${STYLE.TEXT}`,
  'font-size:28px',
  'line-height:36px',
  'font-weight:700',
  'letter-spacing:6px',
].join(';');

function paragraph(text: string): string {
  return `<p style="${PARAGRAPH_STYLE}">${escapeHtml(text)}</p>`;
}

export function buildEmailVerificationMail(input: EmailVerificationMailInput): MailMessage {
  const formattedExpiry = formatWallDateTime(wallClock(input.expiresAt, APP_TIME_ZONE));
  const greeting = TEXTS.GREETING(input.firstName);
  const expiry = TEXT_BLOCK.EXPIRY(formattedExpiry, EMAIL_VERIFICATION_TTL_MINUTES);
  const text = [greeting, TEXT_BLOCK.INTRO, input.code, expiry, TEXT_BLOCK.OUTRO].join('\n\n');
  const html = [
    '<!doctype html>',
    `<html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(TEXT_BLOCK.SUBJECT)}</title></head>`,
    `<body style="margin:0;padding:24px 16px;background:${STYLE.PAGE_BACKGROUND};font-family:${STYLE.FONT_FAMILY}">`,
    `<div style="max-width:480px;margin:0 auto;padding:24px;background:${STYLE.CARD_BACKGROUND};border:1px solid ${STYLE.CARD_BORDER};border-radius:12px">`,
    paragraph(greeting),
    paragraph(TEXT_BLOCK.INTRO),
    `<p style="margin:0 0 16px"><span style="${CODE_STYLE}">${escapeHtml(input.code)}</span></p>`,
    paragraph(expiry),
    paragraph(TEXT_BLOCK.OUTRO),
    '</div></body></html>',
  ].join('');

  return {
    kind: MAIL_KIND.EMAIL_VERIFICATION,
    to: input.to,
    subject: TEXT_BLOCK.SUBJECT,
    text,
    html,
  };
}
