import { APP_TIME_ZONE } from '@/common/constants/time.constants';
import { formatWallDateTime, wallClock } from '@/common/utils/wall-clock';
import type { MailKind, MailMessage } from '@/integrations/mail/types/mail.types';
import { AUTH_MAIL_TEXTS as TEXTS } from '../constants/mail.constants';
import {
  renderActionLinkPayload,
  renderEmailDocument,
  renderFallbackLinkRow,
} from './email-shell.layout';

export type SetPasswordMailParts = {
  kind: MailKind;
  to: string;
  subject: string;
  illustration: string;
  appUrl?: string;
  heading: string;
  preheader: string;
  firstName: string;
  intro: string;
  action: string;
  link: string;
  expiresAt: Date;
  buttonText?: string;
  expiryText?: string;
  outro?: string;
};

const PARAGRAPH_SEPARATOR = '\n\n';
const ACTION_INTRO_PADDING_BOTTOM = 28;

export function joinMailParagraphs(parts: readonly (string | undefined)[]): string {
  return parts.filter((part): part is string => Boolean(part)).join(PARAGRAPH_SEPARATOR);
}

export function buildSetPasswordMail(parts: SetPasswordMailParts): MailMessage {
  const expiry =
    parts.expiryText ?? TEXTS.EXPIRY(formatWallDateTime(wallClock(parts.expiresAt, APP_TIME_ZONE)));
  const greeting = TEXTS.GREETING(parts.firstName);
  const intro = `${parts.intro} ${parts.action}`;

  return {
    kind: parts.kind,
    to: parts.to,
    subject: parts.subject,
    text: joinMailParagraphs([greeting, intro, parts.link, expiry, parts.outro]),
    html: renderEmailDocument({
      subject: parts.subject,
      preheader: parts.preheader,
      illustration: parts.illustration,
      appUrl: parts.appUrl,
      heading: parts.heading,
      greeting,
      intro,
      introPaddingBottom: ACTION_INTRO_PADDING_BOTTOM,
      payloadHtml: renderActionLinkPayload(parts.link, parts.buttonText ?? TEXTS.BUTTON),
      expiry,
      outro: parts.outro,
      fallbackHtml: renderFallbackLinkRow(parts.link),
    }),
  };
}
