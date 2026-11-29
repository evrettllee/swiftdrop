import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { queueDatabase } from '@test/support/queue-database';
import {
  EMAIL_VERIFICATION_MAX_ATTEMPTS,
  EMAIL_VERIFICATION_MESSAGES,
} from '../constants/email-verification.constants';
import { computeOtpDigest } from '../utils/otp';
import { EmailVerificationService } from './email-verification.service';

const NOW_MS = Date.UTC(2026, 10, 29, 12, 0);
const OTP_SECRET = 'unit-test-otp-hmac-secret-at-least-32-chars';

describe('EmailVerificationService confirm', () => {
  function createService(rows: unknown[][]) {
    const fake = queueDatabase(rows);
    const db = {
      transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
    } as unknown as Database;

    return {
      fake,
      service: new EmailVerificationService(
        db,
        { send: jest.fn() } as unknown as MailGateway,
        { getOrThrow: () => OTP_SECRET } as unknown as ConfigService,
        { record: jest.fn() } as unknown as ServiceFailuresService,
        {
          createInTx: jest.fn().mockResolvedValue([]),
          publish: jest.fn(),
        } as unknown as NotificationsService,
      ),
    };
  }

  function unverifiedUser(extra: Record<string, unknown> = {}) {
    return {
      userId: 11,
      email: 'client@example.com',
      firstName: 'Иван',
      emailVerifiedAt: null,
      isBlocked: false,
      deletedAt: null,
      ...extra,
    };
  }

  function challengeRow(code: string, failedAttempts = 0) {
    const challengeSalt = 'd'.repeat(32);

    return {
      verificationTokenId: 7,
      purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
      targetEmail: 'client@example.com',
      challengeSalt,
      tokenHash: computeOtpDigest(OTP_SECRET, {
        userId: 11,
        purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
        targetEmail: 'client@example.com',
        challengeSalt,
        code,
      }),
      failedAttempts,
      expiresAt: new Date(NOW_MS + 60_000),
    };
  }

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW_MS });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('should confirm valid OTP and persist emailVerifiedAt', async () => {
    const { service } = createService([[unverifiedUser()], [challengeRow('009876')], [], []]);

    await expect(service.confirm(11, '009876')).resolves.toEqual({
      message: EMAIL_VERIFICATION_MESSAGES.VERIFIED_SUCCESS,
      emailVerified: true,
    });
  });

  it('should increment failedAttempts and throw 422 on wrong OTP, or 429 on final attempt', async () => {
    const first = createService([[unverifiedUser()], [challengeRow('123456', 1)], []]);
    await expect(first.service.confirm(11, '000000')).rejects.toThrow(
      new UnprocessableEntityException(
        EMAIL_VERIFICATION_MESSAGES.WRONG_CODE(EMAIL_VERIFICATION_MAX_ATTEMPTS - 2),
      ),
    );
    expect(first.fake.calls.find((call) => call.method === 'set')?.args[0]).toEqual({
      failedAttempts: 2,
    });

    const last = createService([
      [unverifiedUser()],
      [challengeRow('123456', EMAIL_VERIFICATION_MAX_ATTEMPTS - 1)],
      [],
    ]);
    await expect(last.service.confirm(11, '000000')).rejects.toThrow(
      new HttpException(
        EMAIL_VERIFICATION_MESSAGES.ATTEMPTS_EXHAUSTED,
        HttpStatus.TOO_MANY_REQUESTS,
      ),
    );
  });

  it('should throw ConflictException, ForbiddenException, or BadRequestException when ineligible', async () => {
    await expect(
      createService([[unverifiedUser({ emailVerifiedAt: new Date(NOW_MS) })]]).service.confirm(
        11,
        '123456',
      ),
    ).rejects.toThrow(ConflictException);
    await expect(
      createService([[unverifiedUser({ isBlocked: true })]]).service.confirm(11, '123456'),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      createService([[unverifiedUser()], []]).service.confirm(11, '123456'),
    ).rejects.toThrow(BadRequestException);
  });
});
