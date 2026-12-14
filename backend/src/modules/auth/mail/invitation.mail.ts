import { MAIL_KIND } from '@/integrations/mail/constants/mail.constants';
import type { MailMessage } from '@/integrations/mail/types/mail.types';
import {
  AUTH_MAIL_TEXTS,
  EMAIL_ASSET_FILES,
  INVITATION_ROLE_LABELS,
} from '../constants/mail.constants';
import { PASSWORD_LINK_TTL_HOURS } from '../constants/password-links.constants';
import type { InvitationMailInput } from '../types/mail.types';
import {
  renderActionLinkPayload,
  renderEmailDocument,
  renderFallbackLinkRow,
} from './email-shell.layout';
import { joinMailParagraphs } from './set-password.mail';

const TEXTS = AUTH_MAIL_TEXTS.INVITATION;
const INVITATION_INTRO_PADDING_BOTTOM = 28;

export function buildInvitationMail(input: InvitationMailInput): MailMessage {
  const greeting = AUTH_MAIL_TEXTS.GREETING(input.firstName);
  const intro = TEXTS.INTRO(INVITATION_ROLE_LABELS[input.roleName], PASSWORD_LINK_TTL_HOURS);

  return {
    kind: MAIL_KIND.INVITATION,
    to: input.to,
    subject: TEXTS.SUBJECT,
    text: joinMailParagraphs([greeting, intro, input.link, TEXTS.OUTRO]),
    html: renderEmailDocument({
      subject: TEXTS.SUBJECT,
      preheader: TEXTS.PREHEADER,
      illustration: EMAIL_ASSET_FILES.PERSON_INVITE,
      appUrl: input.appUrl,
      heading: TEXTS.HEADING,
      greeting,
      intro,
      introPaddingBottom: INVITATION_INTRO_PADDING_BOTTOM,
      payloadHtml: renderActionLinkPayload(input.link, AUTH_MAIL_TEXTS.BUTTON),
      outro: TEXTS.OUTRO,
      fallbackHtml: renderFallbackLinkRow(input.link),
    }),
  };
}
