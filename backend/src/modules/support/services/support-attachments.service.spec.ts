import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import {
  StorageObjectNotFoundError,
  StorageUnavailableError,
} from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import { createSolidPng, createSolidWebp } from '@test/support/chat-images';
import { SUPPORT_ATTACHMENT_CLEANUP_REASONS } from '../constants/support-attachments.constants';
import { SupportAttachmentsService } from './support-attachments.service';
import { SupportImageService } from './support-image.service';

function makeMulterFile(buffer: Buffer, name: string): Express.Multer.File {
  return {
    fieldname: 'files',
    originalname: name,
    encoding: '7bit',
    mimetype: STORAGE_MIME_TYPE.PNG,
    size: buffer.byteLength,
    buffer,
    stream: Readable.from([]),
    destination: '',
    filename: '',
    path: '',
  };
}

describe('SupportAttachmentsService', () => {
  it('should process and upload photographs sequentially and clean up partial uploads on failure', async () => {
    const png1 = await createSolidPng(10, 10);
    const png2 = await createSolidWebp(12, 8);
    const events: string[] = [];

    const realImages = new SupportImageService();
    const images = {
      inspectBatch: jest.fn((files) => realImages.inspectBatch(files)),
      processOne: jest.fn(async (file: Express.Multer.File) => {
        events.push(`process:${file.originalname}`);
        return realImages.processOne(file);
      }),
    } as unknown as SupportImageService;
    const uploadStream = jest
      .fn()
      .mockImplementationOnce(async () => {
        events.push('upload:0');
        return { key: 'support/tickets/2026/12/a.png', sizeBytes: 100, contentType: 'image/png' };
      })
      .mockImplementationOnce(async () => {
        events.push('upload:1');
        throw new StorageUnavailableError('storage_unavailable', 'down');
      });
    const deleteObjectSafely = jest.fn().mockResolvedValue(true);
    const storage = { uploadStream, deleteObjectSafely } as unknown as StorageService;
    const service = new SupportAttachmentsService({} as Database, images, storage);

    await expect(
      service.uploadMessageImages([makeMulterFile(png1, '0.png'), makeMulterFile(png2, '1.jpg')]),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(events).toEqual(['process:0.png', 'upload:0', 'process:1.jpg', 'upload:1']);
    expect(deleteObjectSafely).toHaveBeenCalledTimes(1);
    expect(deleteObjectSafely).toHaveBeenCalledWith(
      'support/tickets/2026/12/a.png',
      SUPPORT_ATTACHMENT_CLEANUP_REASONS.UPLOAD_FAILED,
    );
  });

  it('should reject inaccessible tickets, admin actors, and non-support attachments with 404', async () => {
    const select = jest
      .fn()
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([{ ticketId: 5, userId: 7, status: 'open' }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          innerJoin: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      });
    const db = { select } as unknown as Database;
    const service = new SupportAttachmentsService(
      db,
      new SupportImageService(),
      {} as StorageService,
    );

    await expect(
      service.getAttachmentStream({ userId: 1, role: ROLE.ADMIN }, 5, 10, 1),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.getAttachmentStream({ userId: 9, role: ROLE.CLIENT }, 5, 10, 1),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.getAttachmentStream({ userId: 7, role: ROLE.CLIENT }, 5, 10, 1),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should map StorageObjectNotFoundError to 404 when streaming support attachment', async () => {
    const db = {
      select: jest
        .fn()
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([{ ticketId: 5, userId: 7, status: 'open' }]),
            }),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            innerJoin: jest.fn().mockReturnValue({
              where: jest.fn().mockReturnValue({
                limit: jest.fn().mockResolvedValue([
                  {
                    attachmentId: 1,
                    objectKey: 'support/tickets/2026/12/missing.jpg',
                    mimeType: STORAGE_MIME_TYPE.JPEG,
                    sizeBytes: 123,
                  },
                ]),
              }),
            }),
          }),
        }),
    } as unknown as Database;
    const storage = {
      getObjectStream: jest
        .fn()
        .mockRejectedValue(new StorageObjectNotFoundError('storage_object_not_found', 'missing')),
    } as unknown as StorageService;
    const service = new SupportAttachmentsService(db, new SupportImageService(), storage);

    await expect(
      service.getAttachmentStream({ userId: 7, role: ROLE.CLIENT }, 5, 10, 1),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
