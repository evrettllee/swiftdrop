import { escapeHtml } from '@/common/utils/escape-html';
import { AUTH_MAIL_STYLE as STYLE } from '../constants/mail.constants';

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

export function renderOtpMailBody(input: {
  subject: string;
  greeting: string;
  intro: string;
  code: string;
  expiry: string;
  outro: string;
}): { text: string; html: string } {
  const text = [input.greeting, input.intro, input.code, input.expiry, input.outro].join('\n\n');
  const html = [
    '<!doctype html>',
    `<html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(input.subject)}</title></head>`,
    `<body style="margin:0;padding:24px 16px;background:${STYLE.PAGE_BACKGROUND};font-family:${STYLE.FONT_FAMILY}">`,
    `<div style="max-width:480px;margin:0 auto;padding:24px;background:${STYLE.CARD_BACKGROUND};border:1px solid ${STYLE.CARD_BORDER};border-radius:12px">`,
    paragraph(input.greeting),
    paragraph(input.intro),
    `<p style="margin:0 0 16px"><span style="${CODE_STYLE}">${escapeHtml(input.code)}</span></p>`,
    paragraph(input.expiry),
    paragraph(input.outro),
    '</div></body></html>',
  ].join('');

  return { text, html };
}
