import { NotFoundException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import type { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { queueDatabase } from '@test/support/queue-database';
import { ManagerCourierAvatarService } from './manager-courier-avatar.service';

const COURIER_PROFILE_ID = 9;
const OBJECT_KEY = 'avatars/courier.webp';
const SIZE_BYTES = 1536;

describe('ManagerCourierAvatarService', () => {
  const streamByObjectKey = jest.fn();

  function createService(rows: unknown[][]) {
    const fake = queueDatabase(rows);

    return new ManagerCourierAvatarService(fake.db, {
      streamByObjectKey,
    } as unknown as UserAvatarsService);
  }

  beforeEach(() => {
    streamByObjectKey.mockReset();
  });

  it('should throw NotFoundException when active non-blocked courier avatar is not found', async () => {
    const service = createService([[]]);

    await expect(service.getAvatarStream(COURIER_PROFILE_ID)).rejects.toThrow(NotFoundException);
    expect(streamByObjectKey).not.toHaveBeenCalled();
  });

  it('should stream avatar when active non-blocked courier has an avatar', async () => {
    const expected = {
      stream: Readable.from([Buffer.from('webp')]),
      contentType: STORAGE_MIME_TYPE.WEBP,
      sizeBytes: SIZE_BYTES,
      filename: 'avatar.webp',
    };
    streamByObjectKey.mockResolvedValue(expected);
    const service = createService([[{ objectKey: OBJECT_KEY }]]);

    await expect(service.getAvatarStream(COURIER_PROFILE_ID)).resolves.toBe(expected);
    expect(streamByObjectKey).toHaveBeenCalledWith(OBJECT_KEY);
  });
});
