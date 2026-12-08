import type { NestExpressApplication } from '@nestjs/platform-express';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { MailDeliveryError } from '@/integrations/mail/errors/mail-delivery.error';
import type { MailKind, MailMessage } from '@/integrations/mail/types/mail.types';

const FAKE_FAILURE_CODE = 'EAUTH';
const MAIL_POLL_INTERVAL_MS = 10;
const MAIL_POLL_TIMEOUT_MS = 3000;

export class FakeMailGateway extends MailGateway {
  readonly sentMails: MailMessage[] = [];
  private failuresLeft = 0;

  send(message: MailMessage): Promise<void> {
    if (this.failuresLeft > 0) {
      this.failuresLeft -= 1;

      return Promise.reject(new MailDeliveryError(FAKE_FAILURE_CODE));
    }

    this.sentMails.push(message);

    return Promise.resolve();
  }

  failNextSend(): void {
    this.failuresLeft += 1;
  }

  clearSentMails(): void {
    this.sentMails.length = 0;
    this.failuresLeft = 0;
  }

  lastMailTo(address: string, kind?: MailKind): MailMessage | undefined {
    return this.sentMails.findLast(
      (mail) => mail.to === address && (kind === undefined || mail.kind === kind),
    );
  }
}

export function createMailGatewayMock(): FakeMailGateway {
  return new FakeMailGateway();
}

export function mailGatewayOf(app: NestExpressApplication): FakeMailGateway {
  const gateway = app.get(MailGateway);

  if (!(gateway instanceof FakeMailGateway)) {
    throw new Error('The test app does not use the fake mail gateway');
  }

  return gateway;
}

export async function waitForMailTo(
  app: NestExpressApplication,
  address: string,
  kind?: MailKind,
  timeoutMs = MAIL_POLL_TIMEOUT_MS,
): Promise<MailMessage> {
  const gateway = mailGatewayOf(app);
  const deadline = Date.now() + timeoutMs;
  let mail = gateway.lastMailTo(address, kind);

  while (!mail && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, MAIL_POLL_INTERVAL_MS));
    mail = gateway.lastMailTo(address, kind);
  }

  if (!mail) {
    throw new Error(`Timed out waiting for mail (${kind ?? 'any'})`);
  }

  return mail;
}
