import { Logger } from '@nestjs/common';
import { DatabaseError } from 'pg';
import type { Database, Transaction } from '@/database/database.module';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { SupportEventsService } from './support-events.service';
import {
  SupportCommitUncertainError,
  SupportMessageWriterService,
} from './support-message-writer.service';

function createWriter(commitFailure?: unknown) {
  const tx = {} as Transaction;
  const db = {
    transaction: async <T>(work: (trx: Transaction) => Promise<T>) => {
      const value = await work(tx);
      if (commitFailure) {
        throw commitFailure;
      }
      return value;
    },
  } as unknown as Database;
  const realtime = {
    toTicket: jest.fn(),
    toStaff: jest.fn(),
    toUser: jest.fn(),
  } as unknown as RealtimeEventsService;
  const events = new SupportEventsService(realtime);
  const publishNotification = jest.fn();
  const notifications = {
    createManyInTx: jest.fn().mockResolvedValue([{ notificationId: 1 }]),
    publish: publishNotification,
  } as unknown as NotificationsService;
  const writer = new SupportMessageWriterService(db, events, notifications);

  return { writer, events, notifications, publishNotification };
}

describe('SupportMessageWriterService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should succeed when post-commit event publishing throws', async () => {
    const { writer, events, publishNotification } = createWriter();
    jest.spyOn(events, 'publish').mockImplementation(() => {
      throw new Error('socket failure');
    });
    const logSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const result = await writer.run(async () => 42);

    expect(result).toBe(42);
    expect(publishNotification).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalled();
  });

  it('should succeed when post-commit notification publishing throws', async () => {
    const { writer, publishNotification } = createWriter();
    publishNotification.mockImplementation(() => {
      throw new Error('notification fanout failure');
    });
    const logSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const result = await writer.run(async () => 'ok');

    expect(result).toBe('ok');
    expect(logSpy).toHaveBeenCalled();
  });

  it('should throw SupportCommitUncertainError when COMMIT fails with connection termination', async () => {
    const { writer, events, publishNotification } = createWriter(
      new Error('Connection terminated unexpectedly'),
    );
    const eventsSpy = jest.spyOn(events, 'publish');
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(writer.run(async () => 1)).rejects.toBeInstanceOf(SupportCommitUncertainError);
    expect(eventsSpy).not.toHaveBeenCalled();
    expect(publishNotification).not.toHaveBeenCalled();
  });

  it('should throw SupportCommitUncertainError when COMMIT fails with SQLSTATE 08006', async () => {
    const pgConnError = Object.assign(new DatabaseError('connection failure', 0, 'error'), {
      code: '08006',
    });
    const { writer } = createWriter(pgConnError);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(writer.run(async () => 1)).rejects.toBeInstanceOf(SupportCommitUncertainError);
  });

  it('should preserve deterministic rollback errors', async () => {
    const { writer } = createWriter(new Error('rolled back'));

    const promise = writer.run(async () => 1);
    await expect(promise).rejects.toThrow('rolled back');
    await expect(promise).rejects.not.toBeInstanceOf(SupportCommitUncertainError);
  });
});
