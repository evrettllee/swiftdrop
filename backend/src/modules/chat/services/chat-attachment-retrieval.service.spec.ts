import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { StorageObjectNotFoundError } from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import { ChatAttachmentService } from './chat-attachment.service';
import type { ChatImageService } from './chat-image.service';
import type { ChatSendService } from './chat-send.service';

const PARTICIPANT = { status: ORDER_STATUS.IN_TRANSIT, clientUserId: 10, courierUserId: 20 };

function createParticipantDb(row: unknown): Database {
  const limit = jest.fn().mockResolvedValue(row ? [row] : []);
  const where = jest.fn().mockReturnValue({ limit });
  const leftJoin = jest.fn().mockReturnValue({ where });
  const from = jest.fn().mockReturnValue({ leftJoin, where });

  return { select: jest.fn().mockReturnValue({ from }) } as unknown as Database;
}

describe('ChatAttachmentService retrieval and empty batch validation', () => {
  it('should reject empty files array', async () => {
    const emptyService = new ChatAttachmentService(
      createParticipantDb(null),
      {} as ChatImageService,
      {} as StorageService,
      {} as ChatSendService,
    );

    await expect(
      emptyService.sendAttachments({ role: ROLE.CLIENT, userId: 10 }, 55, [], null),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('should map missing attachment item to NotFoundException', async () => {
    const dbMissingChild = {
      select: jest
        .fn()
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest
                .fn()
                .mockReturnValue({ limit: jest.fn().mockResolvedValue([PARTICIPANT]) }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            innerJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
            }),
          }),
        }),
    } as unknown as Database;
    const service = new ChatAttachmentService(
      dbMissingChild,
      {} as ChatImageService,
      {} as StorageService,
      {} as ChatSendService,
    );

    await expect(
      service.getAttachmentStreamById({ role: ROLE.CLIENT, userId: 10 }, 55, 88, 999),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should map missing legacy stored object to NotFoundException', async () => {
    const dbMissingStorage = {
      select: jest
        .fn()
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            leftJoin: jest.fn().mockReturnValue({
              where: jest
                .fn()
                .mockReturnValue({ limit: jest.fn().mockResolvedValue([PARTICIPANT]) }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            innerJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                orderBy: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
              }),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest
                .fn()
                .mockResolvedValue([{ messageId: 88, attachmentUrl: 'chat/orders/a.jpg' }]),
            }),
          }),
        }),
    } as unknown as Database;
    const storageMissing = {
      getObjectStream: jest
        .fn()
        .mockRejectedValue(new StorageObjectNotFoundError('storage_object_not_found', 'missing')),
    } as unknown as StorageService;
    const service = new ChatAttachmentService(
      dbMissingStorage,
      {} as ChatImageService,
      storageMissing,
      {} as ChatSendService,
    );

    await expect(
      service.getLegacyAttachmentStream({ role: ROLE.CLIENT, userId: 10 }, 55, 88),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
