import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { MailDeliveryError } from '@/integrations/mail/errors/mail-delivery.error';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { queueDatabase } from '@test/support/queue-database';
import {
  EMAIL_VERIFICATION_MESSAGES,
  EMAIL_VERIFICATION_TTL_MS,
} from '../constants/email-verification.constants';
import { computeOtpDigest } from '../utils/otp';
import { EmailVerificationService } from './email-verification.service';

const NOW_MS = Date.UTC(2026, 10, 29, 12, 0);
const OTP_SECRET = 'unit-test-otp-hmac-secret-at-least-32-chars';

describe('EmailVerificationService issue and resend', () => {
  const sendMail = jest.fn<Promise<void>, [unknown]>();
  const recordFailure = jest.fn<Promise<void>, [string, string, string]>();

  function createService(rows: unknown[][]) {
    const fake = queueDatabase(rows);
    const db = {
      transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
    } as unknown as Database;
    const service = new EmailVerificationService(
      db,
      { send: sendMail } as unknown as MailGateway,
      { getOrThrow: () => OTP_SECRET } as unknown as ConfigService,
      { record: recordFailure } as unknown as ServiceFailuresService,
      {
        createInTx: jest.fn().mockResolvedValue([]),
        publish: jest.fn(),
      } as unknown as NotificationsService,
    );

    return { fake, service };
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW_MS });
    sendMail.mockReset().mockResolvedValue(undefined);
    recordFailure.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should issue a 10-minute 6-digit OTP stored only as keyed HMAC digest with salt', async () => {
    const { fake, service } = createService([[], []]);

    const issued = await service.issue(fake.tx, 11, 'client@example.com');
    const inserted = fake.calls.find((call) => call.method === 'values')?.args[0] as {
      userId: number;
      purpose: string;
      targetEmail: string;
      challengeSalt: string;
      tokenHash: string;
      failedAttempts: number;
      expiresAt: Date;
    };

    expect(issued.code).toMatch(/^\d{6}$/);
    expect(issued.expiresAt.getTime()).toBe(NOW_MS + EMAIL_VERIFICATION_TTL_MS);
    expect(inserted).toEqual({
      userId: 11,
      purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
      targetEmail: 'client@example.com',
      challengeSalt: expect.stringMatching(/^[0-9a-f]{32}$/),
      tokenHash: computeOtpDigest(OTP_SECRET, {
        userId: 11,
        purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
        targetEmail: 'client@example.com',
        challengeSalt: inserted.challengeSalt,
        code: issued.code,
      }),
      failedAttempts: 0,
      expiresAt: issued.expiresAt,
    });
    expect(JSON.stringify(inserted)).not.toContain(issued.code);
  });

  it('should suppress SMTP errors in deliverBestEffort and record mail failure', async () => {
    sendMail.mockRejectedValueOnce(new MailDeliveryError('ETIMEDOUT'));
    const { service } = createService([]);

    await expect(
      service.deliverBestEffort(
        { userId: 11, email: 'client@example.com', firstName: 'Иван' },
        { code: '004219', expiresAt: new Date(NOW_MS + 60_000) },
      ),
    ).resolves.toBeUndefined();

    expect(recordFailure).toHaveBeenCalledWith(SERVICE_NAME.MAIL, 'timeout', 'ETIMEDOUT');
  });

  it('should throw retryable 503 on resend SMTP failure after recording failure', async () => {
    sendMail.mockRejectedValueOnce(new MailDeliveryError('EAUTH'));
    const { service } = createService([
      [
        {
          userId: 11,
          email: 'client@example.com',
          firstName: 'Иван',
          emailVerifiedAt: null,
          isBlocked: false,
          deletedAt: null,
        },
      ],
      [],
      [],
      [],
    ]);

    await expect(service.resend(11)).rejects.toThrow(
      new ServiceUnavailableException(EMAIL_VERIFICATION_MESSAGES.DELIVERY_FAILED),
    );
    expect(recordFailure).toHaveBeenCalledWith(SERVICE_NAME.MAIL, 'send_failed', 'EAUTH');
  });
});
