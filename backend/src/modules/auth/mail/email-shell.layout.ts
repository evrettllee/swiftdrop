import { escapeHtml } from '@/common/utils/escape-html';
import { AUTH_MAIL_HEAD_STYLE } from '../constants/mail-css.constants';
import {
  AUTH_MAIL_STYLE as S,
  AUTH_MAIL_TEXTS as TEXTS,
  EMAIL_ASSET_FILES,
} from '../constants/mail.constants';
import { buildEmailAssetUrl, resolvePublicEmailAssetBaseUrl } from '../utils/email-asset-url';

export type EmailDocumentInput = {
  subject: string;
  preheader: string;
  illustration?: string;
  appUrl?: string;
  heading: string;
  greeting?: string;
  intro: string;
  introPaddingBottom?: number;
  payloadHtml: string;
  expiry?: string;
  outro?: string;
  fallbackHtml?: string;
};

const DEFAULT_INTRO_PADDING_BOTTOM = 24;

function wrapTextRow(className: string, style: string, text: string): string {
  return `<tr><td align="center" class="${className}" style="${style}">${escapeHtml(text)}</td></tr>`;
}

function renderBrandHeader(logoUrl?: string): string {
  const safeLogo = logoUrl ? escapeHtml(logoUrl) : undefined;
  const logoCell = safeLogo
    ? [
        `<!--[if mso]><td valign="middle" style="padding-right:8px;font-size:0;line-height:0;"><img src="${safeLogo}" width="26" height="26" alt="" style="display:block;border:0;"></td><![endif]-->`,
        `<!--[if !mso]><!--><td valign="middle" style="font-size:0;line-height:0;"><img src="${safeLogo}" alt="" style="display:inline-block;border:0;width:auto;max-width:26px;height:auto;vertical-align:middle;margin-right:8px;"></td><!--<![endif]-->`,
      ].join('')
    : '';

  return [
    '<tr><td align="center" style="padding:0 0 28px;">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
    logoCell,
    `<td valign="middle" style="font-size:21px;line-height:26px;letter-spacing:-0.01em;"><span class="brand-swift" style="font-weight:500;color:${S.TEXT};">${TEXTS.BRAND_SWIFT}</span><span class="brand-drop" style="font-weight:700;color:${S.ACCENT};">${TEXTS.BRAND_DROP}</span></td>`,
    '</tr></table></td></tr>',
  ].join('');
}

function renderIllustrationRow(illustrationUrl?: string): string {
  if (!illustrationUrl) {
    return '';
  }

  const safeUrl = escapeHtml(illustrationUrl);

  return [
    `<!--[if mso]><tr><td align="center" style="padding:0 0 24px;"><img src="${safeUrl}" width="80" height="80" alt="" style="display:block;border:0;"></td></tr><![endif]-->`,
    `<!--[if !mso]><!--><tr><td align="center" style="padding:0 0 24px;font-size:0;line-height:0;"><img src="${safeUrl}" alt="" style="display:inline-block;border:0;width:auto;max-width:80px;height:auto;border-radius:9999px;"></td></tr><!--<![endif]-->`,
  ].join('');
}

export {
  renderActionLinkPayload,
  renderFallbackLinkRow,
  renderOtpCodePayload,
  renderSecurityNoticePayload,
} from './email-payload.blocks';

function renderBodyCopyBlocks(input: EmailDocumentInput): { leadHtml: string; tailHtml: string } {
  const greetingBlock = input.greeting
    ? wrapTextRow(
        'body-copy',
        `padding:0 0 8px;font-size:15px;line-height:24px;font-weight:600;color:${S.TEXT};word-break:break-word;overflow-wrap:anywhere;`,
        input.greeting,
      )
    : '';
  const introBottom = input.introPaddingBottom ?? DEFAULT_INTRO_PADDING_BOTTOM;
  const introBlock = wrapTextRow(
    'body-copy',
    `padding:0 0 ${introBottom}px;font-size:15px;line-height:24px;color:${S.BODY_TEXT};word-break:break-word;overflow-wrap:anywhere;`,
    input.intro,
  );
  const tailPadding = input.fallbackHtml ? '24px' : '28px';
  const expiryBlock = input.expiry
    ? wrapTextRow(
        'muted-copy',
        `padding:0 0 ${input.outro ? '12px' : tailPadding};font-size:14px;line-height:21px;color:${S.MUTED_TEXT};`,
        input.expiry,
      )
    : '';
  const outroBlock = input.outro
    ? wrapTextRow(
        'muted-copy',
        `padding:0 0 ${tailPadding};font-size:13px;line-height:20px;color:${S.MUTED_TEXT};word-break:break-word;overflow-wrap:anywhere;`,
        input.outro,
      )
    : '';

  return {
    leadHtml: `${greetingBlock}${introBlock}`,
    tailHtml: `${expiryBlock}${outroBlock}${input.fallbackHtml ?? ''}`,
  };
}

export function renderEmailDocument(input: EmailDocumentInput): string {
  const assetBaseUrl = resolvePublicEmailAssetBaseUrl(input.appUrl);
  const logoUrl = buildEmailAssetUrl(assetBaseUrl, EMAIL_ASSET_FILES.LOGO_MARK);
  const illustrationUrl = input.illustration
    ? buildEmailAssetUrl(assetBaseUrl, input.illustration)
    : undefined;
  const { leadHtml, tailHtml } = renderBodyCopyBlocks(input);

  return [
    '<!doctype html>',
    '<html lang="ru"><head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1.0">',
    '<meta http-equiv="X-UA-Compatible" content="IE=edge">',
    '<meta name="x-apple-disable-message-reformatting">',
    '<meta name="color-scheme" content="light dark">',
    '<meta name="supported-color-schemes" content="light dark">',
    `<title>${escapeHtml(input.subject)}</title>`,
    `<style>${AUTH_MAIL_HEAD_STYLE}</style></head>`,
    `<body class="email-canvas" style="margin:0;padding:0;background:${S.CANVAS};background-color:${S.CANVAS};font-family:${S.FONT_FAMILY};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">`,
    `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:${S.CANVAS};">${escapeHtml(input.preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>`,
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="email-canvas" style="background:${S.CANVAS};background-color:${S.CANVAS};">`,
    '<tr><td align="center" class="email-shell" style="padding:48px 24px;">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:480px;">',
    renderBrandHeader(logoUrl),
    renderIllustrationRow(illustrationUrl),
    wrapTextRow(
      'heading',
      `padding:0 0 12px;font-size:24px;line-height:31px;font-weight:600;color:${S.TEXT};`,
      input.heading,
    ),
    leadHtml,
    input.payloadHtml,
    tailHtml,
    `<tr><td class="divider" style="border-top:1px solid ${S.CARD_BORDER};padding:20px 0 0;text-align:center;">`,
    `<span class="footer-copy" style="font-size:13px;line-height:18px;color:${S.MUTED_TEXT};">${TEXTS.FOOTER}</span>`,
    '</td></tr></table></td></tr></table></body></html>',
  ].join('');
}
