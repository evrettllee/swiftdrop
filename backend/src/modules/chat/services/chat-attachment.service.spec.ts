import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { StorageUnavailableError } from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import { ChatAttachmentService } from './chat-attachment.service';
import type { ChatImageService } from './chat-image.service';
import { ChatCommitUncertainError, type ChatSendService } from './chat-send.service';

const PARTICIPANT = { status: ORDER_STATUS.IN_TRANSIT, clientUserId: 10, courierUserId: 20 };

function uploadedObject(key: string) {
  return { key, sizeBytes: 3, contentType: STORAGE_MIME_TYPE.JPEG };
}

function createParticipantDb(row: unknown = PARTICIPANT): Database {
  const limit = jest.fn().mockResolvedValue(row ? [row] : []);
  const where = jest.fn().mockReturnValue({ limit });
  const leftJoin = jest.fn().mockReturnValue({ where });
  const from = jest.fn().mockReturnValue({ leftJoin, where });

  return { select: jest.fn().mockReturnValue({ from }) } as unknown as Database;
}

function createMulterFile(name = 'photo.jpg'): Express.Multer.File {
  return {
    fieldname: 'files',
    originalname: name,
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

  return {
    inspectBatch: jest.fn(),
    processOne: jest.fn().mockImplementation(async (file: Express.Multer.File) => {
      file.buffer = Buffer.alloc(0);
      return normalized;
    }),
  } as unknown as ChatImageService;
}

describe('ChatAttachmentService upload lifecycle', () => {
  it('should preserve deterministic positions and clean up uploaded objects on persistence failure', async () => {
    const uploadStream = jest
      .fn()
      .mockResolvedValueOnce(uploadedObject('chat/orders/2026/11/first.jpg'))
      .mockResolvedValueOnce(uploadedObject('chat/orders/2026/11/second.jpg'));
    const deleteObjectSafely = jest.fn().mockResolvedValue(true);
    const saveWithAttachments = jest.fn().mockRejectedValue(new ConflictException('order closed'));
    const service = new ChatAttachmentService(
      createParticipantDb(),
      createImageMock(),
      { uploadStream, deleteObjectSafely } as unknown as StorageService,
      { saveWithAttachments } as unknown as ChatSendService,
    );

    await expect(
      service.sendAttachments(
        { role: ROLE.CLIENT, userId: 10 },
        55,
        [createMulterFile('1.jpg'), createMulterFile('2.jpg')],
        'Фото',
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(saveWithAttachments).toHaveBeenCalledWith(
      { userId: 10, role: ROLE.CLIENT },
      55,
      'Фото',
      [
        expect.objectContaining({ position: 0, objectKey: 'chat/orders/2026/11/first.jpg' }),
        expect.objectContaining({ position: 1, objectKey: 'chat/orders/2026/11/second.jpg' }),
      ],
    );
    expect(deleteObjectSafely).toHaveBeenCalledWith(
      'chat/orders/2026/11/first.jpg',
      'chat_message_persist_failed',
    );
    expect(deleteObjectSafely).toHaveBeenCalledWith(
      'chat/orders/2026/11/second.jpg',
      'chat_message_persist_failed',
    );
  });

  it('should retain uploaded objects when transaction commit outcome is uncertain', async () => {
    const deleteObjectSafely = jest.fn().mockResolvedValue(true);
    const storage = {
      uploadStream: jest
        .fn()
        .mockResolvedValue(uploadedObject('chat/orders/2026/11/uncertain.jpg')),
      deleteObjectSafely,
    } as unknown as StorageService;
    const chatSend = {
      saveWithAttachments: jest
        .fn()
        .mockRejectedValue(new ChatCommitUncertainError(new Error('Connection terminated'))),
    } as unknown as ChatSendService;
    const service = new ChatAttachmentService(
      createParticipantDb(),
      createImageMock(),
      storage,
      chatSend,
    );

    await expect(
      service.sendAttachments({ role: ROLE.CLIENT, userId: 10 }, 55, [createMulterFile()], null),
    ).rejects.toBeInstanceOf(ChatCommitUncertainError);
    expect(deleteObjectSafely).not.toHaveBeenCalled();
  });

  it('should roll back earlier objects when second upload fails', async () => {
    const deleteObjectSafely = jest.fn().mockResolvedValue(true);
    const saveWithAttachments = jest.fn();
    const storage = {
      uploadStream: jest
        .fn()
        .mockResolvedValueOnce(uploadedObject('chat/orders/2026/11/partial.jpg'))
        .mockRejectedValueOnce(new StorageUnavailableError('storage_unavailable', 'down')),
      deleteObjectSafely,
    } as unknown as StorageService;
    const service = new ChatAttachmentService(createParticipantDb(), createImageMock(), storage, {
      saveWithAttachments,
    } as unknown as ChatSendService);

    await expect(
      service.sendAttachments(
        { role: ROLE.CLIENT, userId: 10 },
        55,
        [createMulterFile('1.jpg'), createMulterFile('2.jpg')],
        null,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(saveWithAttachments).not.toHaveBeenCalled();
    expect(deleteObjectSafely).toHaveBeenCalledWith(
      'chat/orders/2026/11/partial.jpg',
      'chat_attachment_upload_failed',
    );
  });
});
