import { Readable } from 'node:stream';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import {
  StorageError,
  StorageObjectNotFoundError,
} from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import { queueDatabase } from '@test/support/queue-database';
import { UserAvatarsService } from './user-avatars.service';

const OBJECT_KEY = 'avatars/sample-avatar.webp';
const CLEANUP_REASON = 'avatar_removed';
const USER_ID = 14;
const SIZE_BYTES = 2048;

describe('UserAvatarsService', () => {
  const getObjectStream = jest.fn();
  const deleteObjectSafely = jest.fn<Promise<boolean>, [string, string]>();

  function createService(rows: unknown[][] = []) {
    const fake = queueDatabase(rows);

    return {
      fake,
      service: new UserAvatarsService(fake.db, {
        getObjectStream,
        deleteObjectSafely,
      } as unknown as StorageService),
    };
  }

  beforeEach(() => {
    getObjectStream.mockReset();
    deleteObjectSafely.mockReset().mockResolvedValue(true);
  });

  it('should return null objectKey when user has no avatar row', async () => {
    const { service } = createService([[]]);

    await expect(service.findObjectKey(USER_ID)).resolves.toBeNull();
  });

  it('should return private WebP stream payload when object exists in storage', async () => {
    const stream = Readable.from([Buffer.from('webp')]);
    getObjectStream.mockResolvedValue({
      stream,
      mimeType: STORAGE_MIME_TYPE.WEBP,
      sizeBytes: SIZE_BYTES,
    });
    const { service } = createService();

    const result = await service.streamByObjectKey(OBJECT_KEY);

    expect(result).toEqual({
      stream,
      contentType: STORAGE_MIME_TYPE.WEBP,
      sizeBytes: SIZE_BYTES,
      filename: 'avatar.webp',
    });
  });

  it('should throw NotFoundException when avatar object is missing in storage', async () => {
    getObjectStream.mockRejectedValue(new StorageObjectNotFoundError('missing', OBJECT_KEY));
    const { service } = createService();

    await expect(service.streamByObjectKey(OBJECT_KEY)).rejects.toThrow(NotFoundException);
  });

  it('should throw ServiceUnavailableException when storage backend fails', async () => {
    getObjectStream.mockRejectedValue(new StorageError('upstream unavailable', 'UPLOAD_FAILED'));
    const { service } = createService();

    await expect(service.streamByObjectKey(OBJECT_KEY)).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('should delegate safe object deletion to storage service', async () => {
    const { service } = createService();

    await expect(service.deleteObjectSafely(OBJECT_KEY, CLEANUP_REASON)).resolves.toBe(true);
    expect(deleteObjectSafely).toHaveBeenCalledWith(OBJECT_KEY, CLEANUP_REASON);
  });
});
