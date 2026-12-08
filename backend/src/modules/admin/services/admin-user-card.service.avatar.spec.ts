import { NotFoundException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import type { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { queueDatabase } from '@test/support/queue-database';
import { AdminUserCardService } from './admin-user-card.service';

const TARGET_USER_ID = 25;
const OBJECT_KEY = 'avatars/managed-user.webp';
const SIZE_BYTES = 1024;

describe('AdminUserCardService avatar retrieval', () => {
  const streamByObjectKey = jest.fn();

  function createService(rows: unknown[][]) {
    const fake = queueDatabase(rows);

    return new AdminUserCardService(fake.db, {
      streamByObjectKey,
    } as unknown as UserAvatarsService);
  }

  beforeEach(() => {
    streamByObjectKey.mockReset();
  });

  it('should throw NotFoundException when target user has no accessible avatar', async () => {
    const service = createService([[]]);

    await expect(service.getAvatarStream(TARGET_USER_ID)).rejects.toThrow(NotFoundException);
    expect(streamByObjectKey).not.toHaveBeenCalled();
  });

  it('should stream avatar when managed user has stored object key', async () => {
    const expected = {
      stream: Readable.from([Buffer.from('webp')]),
      contentType: STORAGE_MIME_TYPE.WEBP,
      sizeBytes: SIZE_BYTES,
      filename: 'avatar.webp',
    };
    streamByObjectKey.mockResolvedValue(expected);
    const service = createService([[{ objectKey: OBJECT_KEY }]]);

    await expect(service.getAvatarStream(TARGET_USER_ID)).resolves.toBe(expected);
    expect(streamByObjectKey).toHaveBeenCalledWith(OBJECT_KEY);
  });
});
