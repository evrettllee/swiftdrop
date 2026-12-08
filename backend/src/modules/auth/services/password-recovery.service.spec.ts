import type { ConfigService } from '@nestjs/config';
import { ThrottlerException, type ThrottlerStorage } from '@nestjs/throttler';
import { ROLE } from '@/common/enums/role.enum';
import { SERVICE_NAME } from '@/common/enums/service-name.enum';
import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { MailDeliveryError } from '@/integrations/mail/errors/mail-delivery.error';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { queueDatabase } from '@test/support/queue-database';
import { FORGOT_PASSWORD_RESPONSE_MESSAGE } from '../constants/password-links.constants';
import type { PasswordLinksService } from './password-links.service';
import { PasswordRecoveryService } from './password-recovery.service';

describe('PasswordRecoveryService', () => {
  const sendMail = jest.fn<Promise<void>, [unknown]>();
  const issue = jest.fn();
  const recordFailure = jest.fn<Promise<void>, [string, string, string]>();
  const increment = jest.fn();

  function createService(rows: unknown[][]) {
    const fake = queueDatabase(rows);
    const db = {
      transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
    } as unknown as Database;

    return new PasswordRecoveryService(
      db,
      { increment } as unknown as ThrottlerStorage,
      { issue } as unknown as PasswordLinksService,
      { send: sendMail } as unknown as MailGateway,
      { getOrThrow: () => 'http://localhost:5173' } as unknown as ConfigService,
      { record: recordFailure } as unknown as ServiceFailuresService,
    );
  }

  function candidateRow(roleName: string, extra: Record<string, unknown> = {}) {
    return {
      user: {
        userId: 5,
        email: 'user@example.com',
        firstName: 'Анна',
        isBlocked: false,
        deletedAt: null,
        emailVerifiedAt: new Date(),
        passwordHash: 'hash',
        lastLoginAt: new Date(),
        ...extra,
      },
      roleName,
    };
  }

  beforeEach(() => {
    sendMail.mockReset().mockResolvedValue(undefined);
    issue.mockReset().mockResolvedValue({
      token: 'A'.repeat(43),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });
    recordFailure.mockReset().mockResolvedValue(undefined);
    increment.mockReset().mockResolvedValue({ isBlocked: false });
  });

  it('should enqueue and send recovery mail asynchronously for an eligible verified user', async () => {
    const service = createService([[candidateRow(ROLE.CLIENT)]]);

    const response = await service.requestRecovery('user@example.com');
    await service.waitForIdle();

    expect(response).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });
    expect(issue).toHaveBeenCalledTimes(1);
    expect(issue.mock.calls[0]?.[1]).toEqual({
      userId: 5,
      kind: TOKEN_KIND.RECOVERY,
      createdBy: null,
      targetEmail: 'user@example.com',
    });
    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('should skip mail for ineligible users without changing the public response', async () => {
    const service = createService([[candidateRow(ROLE.ADMIN)]]);

    const response = await service.requestRecovery('admin@example.com');
    await service.waitForIdle();

    expect(response).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });
    expect(issue).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('should return neutral response and record sanitized failure when background SMTP throws', async () => {
    sendMail.mockRejectedValueOnce(new MailDeliveryError('EAUTH'));
    const service = createService([[candidateRow(ROLE.COURIER)]]);

    const response = await service.requestRecovery('user@example.com');
    await service.waitForIdle();

    expect(response).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });
    expect(recordFailure).toHaveBeenCalledWith(SERVICE_NAME.MAIL, 'send_failed', 'EAUTH');
  });

  it('should throw ThrottlerException before dispatch when email throttle blocks', async () => {
    increment.mockResolvedValueOnce({ isBlocked: true });
    const service = createService([]);

    await expect(service.requestRecovery('user@example.com')).rejects.toBeInstanceOf(
      ThrottlerException,
    );
    expect(issue).not.toHaveBeenCalled();
  });
});
