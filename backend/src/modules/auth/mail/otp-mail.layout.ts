import { renderEmailDocument, renderOtpCodePayload } from './email-shell.layout';
import { joinMailParagraphs } from './set-password.mail';

export function renderOtpMailBody(input: {
  subject: string;
  preheader: string;
  illustration: string;
  appUrl?: string;
  heading: string;
  greeting: string;
  intro: string;
  code: string;
  expiry: string;
  outro: string;
}): { text: string; html: string } {
  const text = joinMailParagraphs([
    input.greeting,
    input.intro,
    input.code,
    input.expiry,
    input.outro,
  ]);
  const html = renderEmailDocument({
    subject: input.subject,
    preheader: input.preheader,
    illustration: input.illustration,
    appUrl: input.appUrl,
    heading: input.heading,
    greeting: input.greeting,
    intro: input.intro,
    payloadHtml: renderOtpCodePayload(input.code),
    expiry: input.expiry,
    outro: input.outro,
  });

  return { text, html };
}
