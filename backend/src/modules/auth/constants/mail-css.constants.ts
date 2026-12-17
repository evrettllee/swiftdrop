import { AUTH_MAIL_STYLE as S } from './mail.constants';

export const AUTH_MAIL_HEAD_STYLE = [
  ':root{color-scheme:light dark;supported-color-schemes:light dark;}',
  '@media only screen and (max-width:600px){',
  '.email-shell{padding:32px 20px !important;}',
  '.cta-table{width:100% !important;}',
  '.cta-td,.cta-btn{width:100% !important;display:block !important;box-sizing:border-box !important;text-align:center !important;}',
  '.otp-surface{padding:14px 18px 14px 24px !important;}',
  '.otp-value{font-size:30px !important;letter-spacing:6px !important;}',
  '}',
  '@media (prefers-color-scheme:dark){',
  `body,.email-canvas{background:${S.CANVAS_DARK} !important;background-color:${S.CANVAS_DARK} !important;}`,
  `.brand-swift,.heading,.otp-value,.security-note{color:${S.TEXT_DARK} !important;}`,
  `.brand-drop,.fallback-link{color:${S.ACCENT_DARK} !important;}`,
  `.body-copy{color:${S.BODY_TEXT_DARK} !important;}`,
  `.muted-copy,.footer-copy{color:${S.MUTED_TEXT_DARK} !important;}`,
  `.cta-td,.cta-btn{background:${S.CTA_DARK} !important;background-color:${S.CTA_DARK} !important;border-color:${S.CTA_DARK} !important;color:${S.ON_ACCENT} !important;}`,
  `.otp-surface{background:${S.SURFACE_MUTED_DARK} !important;background-color:${S.SURFACE_MUTED_DARK} !important;}`,
  `.divider{border-top-color:${S.CARD_BORDER_DARK} !important;}`,
  '}',
].join('');
