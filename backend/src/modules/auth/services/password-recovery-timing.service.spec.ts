import { performance } from 'node:perf_hooks';
import type { ConfigService } from '@nestjs/config';
import type { ThrottlerStorage } from '@nestjs/throttler';
import { ROLE } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import type { ServiceFailuresService } from '@/modules/service-failures/services/service-failures.service';
import { queueDatabase } from '@test/support/queue-database';
import {
  FORGOT_PASSWORD_RESPONSE_MESSAGE,
  PASSWORD_RECOVERY_QUEUE_CAPACITY,
} from '../constants/password-links.constants';
import type { PasswordLinksService } from './password-links.service';
import { PasswordRecoveryService } from './password-recovery.service';

describe('PasswordRecoveryService async dispatch and saturation', () => {
  function createService(rows: unknown[][], sendImpl: () => Promise<void>) {
    const fake = queueDatabase(rows);
    const db = {
      transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
    } as unknown as Database;

    return {
      fake,
      service: new PasswordRecoveryService(
        db,
        {
          increment: jest.fn().mockResolvedValue({ isBlocked: false }),
        } as unknown as ThrottlerStorage,
        {
          issue: jest.fn().mockResolvedValue({
            token: 'A'.repeat(43),
            expiresAt: new Date(Date.now() + 30 * 60 * 1000),
          }),
        } as unknown as PasswordLinksService,
        { send: sendImpl } as unknown as MailGateway,
        { getOrThrow: () => 'http://localhost:5173' } as unknown as ConfigService,
        { record: jest.fn().mockResolvedValue(undefined) } as unknown as ServiceFailuresService,
      ),
    };
  }

  it('should return immediately without awaiting slow SMTP and shut down cleanly after draining active mail', async () => {
    let releaseMail!: () => void;
    const mailGate = new Promise<void>((resolve) => {
      releaseMail = resolve;
    });
    const { service } = createService(
      [
        [
          {
            user: {
              userId: 5,
              email: 'user@example.com',
              firstName: 'Анна',
              isBlocked: false,
              deletedAt: null,
              emailVerifiedAt: new Date(),
              passwordHash: 'hash',
              lastLoginAt: new Date(),
            },
            roleName: ROLE.CLIENT,
          },
        ],
      ],
      () => mailGate,
    );

    const start = performance.now();
    const response = await service.requestRecovery('user@example.com');
    const elapsedMs = performance.now() - start;

    expect(response).toEqual({ message: FORGOT_PASSWORD_RESPONSE_MESSAGE });
    expect(elapsedMs).toBeLessThan(100);

    let shutdownDone = false;
    const shutdownPromise = service.onModuleDestroy().then(() => {
      shutdownDone = true;
    });
    await Promise.resolve();
    expect(shutdownDone).toBe(false);

    releaseMail();
    await shutdownPromise;
    expect(shutdownDone).toBe(true);
  });

  it('should handle queue saturation without failing or disclosing account existence', async () => {
    let releaseMail!: () => void;
    const blockGate = new Promise<void>((resolve) => {
      releaseMail = resolve;
    });
    const rows = Array.from({ length: PASSWORD_RECOVERY_QUEUE_CAPACITY + 5 }, () => [
      {
        user: {
          userId: 5,
          email: 'user@example.com',
          firstName: 'Анна',
          isBlocked: false,
          deletedAt: null,
          emailVerifiedAt: new Date(),
          passwordHash: 'hash',
          lastLoginAt: new Date(),
        },
        roleName: ROLE.CLIENT,
      },
    ]);
    const { service } = createService(rows, () => blockGate);

    for (let i = 0; i < PASSWORD_RECOVERY_QUEUE_CAPACITY + 5; i += 1) {
      await expect(service.requestRecovery(`user.${i}@example.com`)).resolves.toEqual({
        message: FORGOT_PASSWORD_RESPONSE_MESSAGE,
      });
    }

    releaseMail();
    await service.onModuleDestroy();
  });
});
