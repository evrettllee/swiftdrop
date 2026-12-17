import { escapeHtml } from '@/common/utils/escape-html';
import { AUTH_MAIL_STYLE as S, AUTH_MAIL_TEXTS as TEXTS } from '../constants/mail.constants';

export function renderActionLinkPayload(link: string, buttonText: string): string {
  const safeLink = escapeHtml(link);
  const buttonStyle = `display:inline-block;padding:13px 28px;background:${S.ACCENT};background-color:${S.ACCENT};border:1px solid ${S.ACCENT};border-radius:8px;font-size:15px;line-height:20px;font-weight:600;color:${S.ON_ACCENT};text-decoration:none;`;

  return [
    '<tr><td align="center" style="padding:0 0 24px;">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="cta-table"><tr>',
    `<td align="center" bgcolor="${S.ACCENT}" class="cta-td" style="background:${S.ACCENT};background-color:${S.ACCENT};border-radius:8px;">`,
    `<a href="${safeLink}" target="_blank" rel="noopener" class="cta-btn" style="${buttonStyle}">${escapeHtml(buttonText)}</a>`,
    '</td></tr></table></td></tr>',
  ].join('');
}

export function renderFallbackLinkRow(
  link: string,
  fallbackLabel: string = TEXTS.ACTION_FALLBACK_LABEL,
): string {
  const safeLink = escapeHtml(link);

  return [
    `<tr><td align="center" class="muted-copy" style="padding:0 0 28px;font-size:12px;line-height:18px;color:${S.MUTED_TEXT};word-break:break-all;overflow-wrap:anywhere;">`,
    `${escapeHtml(fallbackLabel)}<br>`,
    `<a href="${safeLink}" target="_blank" rel="noopener" class="fallback-link" style="color:${S.ACCENT};text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">${safeLink}</a>`,
    '</td></tr>',
  ].join('');
}

export function renderOtpCodePayload(code: string): string {
  const pillStyle = `background:${S.SURFACE_MUTED};background-color:${S.SURFACE_MUTED};border-radius:12px;padding:16px 24px 16px 32px;`;
  const codeStyle = `font-family:${S.MONO_FONT_FAMILY};font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px;font-variant-numeric:tabular-nums;color:${S.TEXT};white-space:nowrap;-webkit-user-select:all;user-select:all;`;

  return [
    '<tr><td align="center" style="padding:0 0 24px;">',
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>',
    `<td align="center" class="otp-surface" style="${pillStyle}">`,
    `<span class="otp-value" style="${codeStyle}">${escapeHtml(code)}</span>`,
    '</td></tr></table></td></tr>',
  ].join('');
}

export function renderSecurityNoticePayload(notice: string): string {
  const style = `padding:0 0 28px;font-size:14px;line-height:22px;font-weight:600;color:${S.TEXT};word-break:break-word;overflow-wrap:anywhere;`;

  return `<tr><td align="center" class="security-note" style="${style}">${escapeHtml(notice)}</td></tr>`;
}
