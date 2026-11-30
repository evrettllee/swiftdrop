import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Readable } from 'node:stream';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import {
  StorageObjectNotFoundError,
  StorageUnavailableError,
} from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import { ChatAttachmentService } from './chat-attachment.service';
import type { ChatImageService } from './chat-image.service';
import type { ChatSendService } from './chat-send.service';

const PARTICIPANT = { status: ORDER_STATUS.IN_TRANSIT, clientUserId: 10, courierUserId: 20 };

function createDbMock(row: unknown): Database {
  const limit = jest.fn().mockResolvedValue(row ? [row] : []);
  const where = jest.fn().mockReturnValue({ limit });
  const leftJoin = jest.fn().mockReturnValue({ where });
  const from = jest.fn().mockReturnValue({ leftJoin, where });
  return { select: jest.fn().mockReturnValue({ from }) } as unknown as Database;
}

function createMulterFile(): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'photo.jpg',
    encoding: '7bit',
    mimetype: STORAGE_MIME_TYPE.JPEG,
    size: 16,
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
    stream: Readable.from([]),
    destination: '',
    filename: '',
    path: '',
  };
}

function createImageMock(): ChatImageService {
  const normalized = {
    buffer: Buffer.from([0xff, 0xd8, 0xff]),
    mimeType: STORAGE_MIME_TYPE.JPEG,
    sizeBytes: 3,
    width: 10,
    height: 10,
  };
  return { process: jest.fn().mockResolvedValue(normalized) } as unknown as ChatImageService;
}

describe('ChatAttachmentService', () => {
  it('should clean up uploaded object and preserve error when transaction persistence fails', async () => {
    const db = createDbMock(PARTICIPANT);
    const uploadStream = jest.fn().mockResolvedValue({
      key: 'chat/orders/2026/11/orphan-key.jpg',
      sizeBytes: 3,
      contentType: STORAGE_MIME_TYPE.JPEG,
    });
    const deleteObjectSafely = jest.fn().mockResolvedValue(true);
    const storage = { uploadStream, deleteObjectSafely } as unknown as StorageService;
    const chatSend = {
      saveWithAttachment: jest.fn().mockRejectedValue(new ConflictException('order closed')),
    } as unknown as ChatSendService;
    const service = new ChatAttachmentService(db, createImageMock(), storage, chatSend);

    await expect(
      service.sendAttachment({ role: ROLE.CLIENT, userId: 10 }, 55, createMulterFile(), 'Фото'),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(uploadStream).toHaveBeenCalledTimes(1);
    expect(deleteObjectSafely).toHaveBeenCalledWith(
      'chat/orders/2026/11/orphan-key.jpg',
      'chat_message_persist_failed',
    );
  });

  it('should map storage unavailability during upload without persisting message', async () => {
    const storage = {
      uploadStream: jest
        .fn()
        .mockRejectedValue(new StorageUnavailableError('storage_unavailable', 'down')),
    } as unknown as StorageService;
    const saveWithAttachment = jest.fn();
    const service = new ChatAttachmentService(
      createDbMock(PARTICIPANT),
      createImageMock(),
      storage,
      { saveWithAttachment } as unknown as ChatSendService,
    );

    await expect(
      service.sendAttachment({ role: ROLE.CLIENT, userId: 10 }, 55, createMulterFile(), null),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(saveWithAttachment).not.toHaveBeenCalled();
  });

  it('should reject missing file and map missing stored object to NotFoundException', async () => {
    const service = new ChatAttachmentService(
      createDbMock(null),
      {} as ChatImageService,
      {} as StorageService,
      {} as ChatSendService,
    );
    await expect(
      service.sendAttachment({ role: ROLE.CLIENT, userId: 10 }, 55, undefined, null),
    ).rejects.toBeInstanceOf(BadRequestException);

    const dbWithMessage = {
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
    const retrievalService = new ChatAttachmentService(
      dbWithMessage,
      {} as ChatImageService,
      storageMissing,
      {} as ChatSendService,
    );

    await expect(
      retrievalService.getAttachmentStream({ role: ROLE.CLIENT, userId: 10 }, 55, 88),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
