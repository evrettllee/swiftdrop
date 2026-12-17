import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import { ChatAttachmentService } from './chat-attachment.service';
import type { ChatImageService } from './chat-image.service';
import type { ChatSendService } from './chat-send.service';

const PARTICIPANT = { status: ORDER_STATUS.IN_TRANSIT, clientUserId: 10, courierUserId: 20 };

describe('ChatAttachmentService DB MIME streaming', () => {
  it('should stream persisted attachment with DB mimeType instead of storage contentType', async () => {
    const dbFound = {
      select: jest
        .fn()
        .mockReturnValueOnce({
          from: () => ({
            leftJoin: () => ({ where: () => ({ limit: () => Promise.resolve([PARTICIPANT]) }) }),
          }),
        })
        .mockReturnValueOnce({
          from: () => ({
            innerJoin: () => ({
              where: () => ({
                limit: () =>
                  Promise.resolve([
                    {
                      attachmentId: 7,
                      objectKey: 'chat/orders/a.webp',
                      mimeType: 'image/webp',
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
        .mockResolvedValue({ stream: {}, contentType: 'text/html', sizeBytes: 123, etag: '"e1"' }),
    } as unknown as StorageService;
    const service = new ChatAttachmentService(
      dbFound,
      {} as ChatImageService,
      storage,
      {} as ChatSendService,
    );

    const stream = await service.getAttachmentStreamById(
      { role: ROLE.CLIENT, userId: 10 },
      55,
      88,
      7,
    );

    expect(stream.contentType).toBe('image/webp');
    expect(stream.filename).toBe('photo-88-7.webp');
  });
});
