import type { HttpException } from '@nestjs/common';
import type { Database, Transaction } from '@/database/database.module';
import { queueDatabase } from '@test/support/queue-database';
import { AUTHOR, inserted, OPEN, setUpSupport, STAFF, state } from '@test/support/support-fakes';
import type { CreateTicketPayload } from '../dto/support-multipart.dto';
import type { SupportAuthor, SupportTransaction } from '../types/support.types';
import type { SupportAttachmentsService } from './support-attachments.service';
import {
  SupportCommitUncertainError,
  type SupportMessageWriterService,
} from './support-message-writer.service';
import { SupportTicketCreationService } from './support-ticket-creation.service';
import type { SupportTicketsService } from './support-tickets.service';

const CLIENT: SupportAuthor = { userId: 7, role: 'client' };
const ACTIVE_CLIENT = [{ isBlocked: false, deletedAt: null, roleName: 'client' }];
const DTO: CreateTicketPayload = {
  topic: 'order_problem',
  subject: null,
  orderId: 12,
  message: 'Где заказ?',
};
const UPLOADED = [
  {
    position: 0,
    objectKey: 'support/tickets/2026/12/a.jpg',
    mimeType: 'image/jpeg' as const,
    sizeBytes: 100,
    width: 10,
    height: 10,
  },
];

const failureOf = async (promise: Promise<unknown>) =>
  ((await promise.catch((caught: unknown) => caught)) as HttpException).getResponse();

function setUpCreate(results: unknown[][], failure?: Error) {
  const fake = queueDatabase(results);
  const outside = queueDatabase([[{ orderId: 12 }], []]);
  const db = {
    transaction: async <T>(work: (tx: Transaction) => Promise<T>) => {
      const result = await work(fake.tx);
      if (failure) {
        throw failure;
      }
      return result;
    },
    select: (...args: unknown[]) => (outside.db.select as (...a: unknown[]) => unknown)(...args),
  } as unknown as Database;
  const write = jest.fn().mockResolvedValue({ messageId: 1, sentAt: new Date() });
  const uploadMessageImages = jest.fn().mockResolvedValue(UPLOADED);
  const cleanupUploaded = jest.fn().mockResolvedValue(undefined);
  const service = new SupportTicketCreationService(
    db,
    {
      write,
      created: jest.fn(),
      run: <T>(work: (tx: SupportTransaction) => Promise<T>) =>
        db.transaction((tx) => work({ tx, pending: [] })),
    } as unknown as SupportMessageWriterService,
    { get: jest.fn().mockResolvedValue({ id: 3 }) } as unknown as SupportTicketsService,
    {
      inspectFiles: jest.fn(),
      uploadMessageImages,
      cleanupUploaded,
    } as unknown as SupportAttachmentsService,
  );
  return { service, write, cleanupUploaded };
}

describe('Support transaction safety', () => {
  it('should reject creation with 401 and clean up objects if user is blocked during upload', async () => {
    const blocked = [{ isBlocked: true, deletedAt: null, roleName: 'client' }];
    const { service, write, cleanupUploaded } = setUpCreate([blocked]);
    expect(await failureOf(service.create(CLIENT, DTO))).toMatchObject({ statusCode: 401 });
    expect(write).not.toHaveBeenCalled();
    expect(cleanupUploaded).toHaveBeenCalledWith(UPLOADED, 'support_message_persist_failed');
  });

  it('should preserve creation objects when commit outcome is uncertain', async () => {
    const uncertain = new SupportCommitUncertainError(
      new Error('Connection terminated unexpectedly'),
    );
    const { service, cleanupUploaded } = setUpCreate(
      [ACTIVE_CLIENT, [{ orderId: 12 }], [{ ticketId: 3 }]],
      uncertain,
    );
    await expect(service.create(CLIENT, DTO)).rejects.toBeInstanceOf(SupportCommitUncertainError);
    expect(cleanupUploaded).not.toHaveBeenCalled();
  });

  it('should reject reply with 401 and clean up objects if author is blocked during upload', async () => {
    const blocked = [{ isBlocked: true, deletedAt: null, roleName: 'client' }];
    const { service, uploadMessageImages, cleanupUploaded } = setUpSupport([OPEN, blocked]);
    uploadMessageImages.mockResolvedValueOnce(UPLOADED);
    expect(await failureOf(service.send(AUTHOR, 3, 'Текст'))).toMatchObject({ statusCode: 401 });
    expect(cleanupUploaded).toHaveBeenCalledWith(UPLOADED, 'support_message_persist_failed');
  });

  it('should reject reply with 403 and clean up objects if staff loses role during upload', async () => {
    const demoted = [{ isBlocked: false, deletedAt: null, roleName: 'client' }];
    const { service, uploadMessageImages, cleanupUploaded } = setUpSupport([OPEN, demoted]);
    uploadMessageImages.mockResolvedValueOnce(UPLOADED);
    expect(await failureOf(service.send(STAFF, 3, 'Текст'))).toMatchObject({ statusCode: 403 });
    expect(cleanupUploaded).toHaveBeenCalledWith(UPLOADED, 'support_message_persist_failed');
  });

  it('should preserve reply objects when commit outcome is uncertain', async () => {
    const { service, log, uploadMessageImages, cleanupUploaded } = setUpSupport(
      [
        OPEN,
        ACTIVE_CLIENT,
        OPEN,
        inserted(7),
        state(true),
        [{ senderFirstName: 'Иван', senderLastName: 'Петров' }],
      ],
      new Error('Connection terminated unexpectedly'),
    );
    uploadMessageImages.mockResolvedValueOnce(UPLOADED);
    await expect(service.send(AUTHOR, 3, 'Текст')).rejects.toBeInstanceOf(
      SupportCommitUncertainError,
    );
    expect(log).toEqual([]);
    expect(cleanupUploaded).not.toHaveBeenCalled();
  });
});
