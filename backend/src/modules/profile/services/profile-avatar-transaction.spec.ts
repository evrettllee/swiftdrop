import { ServiceUnavailableException } from '@nestjs/common';
import { ROLE } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import type { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { queueDatabase } from '@test/support/queue-database';
import { PROFILE_AVATAR_CLEANUP_REASONS, PROFILE_MESSAGES } from '../constants/profile.constants';
import type { ProfileResponse } from '../types/profile.types';
import { ProfileAvatarService } from './profile-avatar.service';
import type { ProfileService } from './profile.service';

const USER_ID = 11;
const NEW_KEY = 'avatars/new-key.webp';
const OLD_KEY = 'avatars/old-key.webp';
const SIZE_BYTES = 4096;

function activeProfileRow() {
  const now = new Date('2026-11-30T10:00:00.000Z');
  return {
    user: {
      userId: USER_ID,
      roleId: 1,
      firstName: 'Иван',
      lastName: 'Петров',
      email: 'ivan@example.com',
      passwordHash: 'hash',
      phone: '+375291234567',
      isBlocked: false,
      emailVerifiedAt: now,
      deletedAt: null,
      lastLoginAt: now,
      sessionsValidAfter: now,
      createdAt: now,
    },
    roleName: ROLE.CLIENT,
    avatarUpdatedAt: null,
  };
}

const fakeFile = (): Express.Multer.File =>
  ({ buffer: Buffer.from('raw-image') }) as Express.Multer.File;

describe('ProfileAvatarService transaction lifecycle', () => {
  const processImage = jest.fn();
  const uploadStream = jest.fn();
  const findObjectKey = jest.fn();
  const upsertInTx = jest.fn();
  const removeInTx = jest.fn();
  const streamByObjectKey = jest.fn();
  const deleteObjectSafely = jest.fn<Promise<boolean>, [string, string]>();
  const assembleProfile = jest.fn<Promise<ProfileResponse>, [unknown, unknown]>();

  function buildService(commitError: Error) {
    const fake = queueDatabase([[activeProfileRow()], [activeProfileRow()]]);
    const db = {
      select: (...args: Parameters<Database['select']>) => fake.db.select(...args),
      transaction: async <T>(cb: (tx: Transaction) => Promise<T>) => {
        await cb(fake.tx);
        throw commitError;
      },
    } as unknown as Database;

    return new ProfileAvatarService(
      db,
      { process: processImage } as unknown as ImageProcessingService,
      { uploadStream } as unknown as StorageService,
      {
        findObjectKey,
        upsertInTx,
        removeInTx,
        streamByObjectKey,
        deleteObjectSafely,
      } as unknown as UserAvatarsService,
      { assembleProfile } as unknown as ProfileService,
    );
  }

  beforeEach(() => {
    jest.clearAllMocks();
    processImage.mockResolvedValue({
      buffer: Buffer.from('normalized-webp'),
      mimeType: STORAGE_MIME_TYPE.WEBP,
      sizeBytes: SIZE_BYTES,
      width: 512,
      height: 512,
    });
    uploadStream.mockResolvedValue({
      key: NEW_KEY,
      mimeType: STORAGE_MIME_TYPE.WEBP,
      sizeBytes: SIZE_BYTES,
    });
    upsertInTx.mockResolvedValue({ previousKey: OLD_KEY, updatedAt: new Date() });
    deleteObjectSafely.mockResolvedValue(true);
    assembleProfile.mockResolvedValue({ avatarUrl: '/api/profile/avatar?v=1' } as ProfileResponse);
  });

  it('should retain newly uploaded object and old object on ambiguous post-work commit failure', async () => {
    const service = buildService(new Error('Connection terminated unexpectedly'));

    await expect(service.uploadAvatar(USER_ID, fakeFile())).rejects.toMatchObject({
      constructor: ServiceUnavailableException,
      message: PROFILE_MESSAGES.AVATAR_COMMIT_UNCERTAIN,
    });

    expect(deleteObjectSafely).not.toHaveBeenCalled();
  });

  it('should delete newly uploaded object on non-ambiguous error after work', async () => {
    const service = buildService(new Error('serialization failure'));

    await expect(service.uploadAvatar(USER_ID, fakeFile())).rejects.toThrow(
      'serialization failure',
    );

    expect(deleteObjectSafely).toHaveBeenCalledTimes(1);
    expect(deleteObjectSafely).toHaveBeenCalledWith(
      NEW_KEY,
      PROFILE_AVATAR_CLEANUP_REASONS.ROLLBACK,
    );
  });

  it('should tolerate cleanup storage failure after replacement commit', async () => {
    const fake = queueDatabase([[activeProfileRow()], [activeProfileRow()]]);
    const db = {
      select: (...args: Parameters<Database['select']>) => fake.db.select(...args),
      transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
    } as unknown as Database;
    const service = new ProfileAvatarService(
      db,
      { process: processImage } as unknown as ImageProcessingService,
      { uploadStream } as unknown as StorageService,
      {
        findObjectKey,
        upsertInTx,
        removeInTx,
        streamByObjectKey,
        deleteObjectSafely,
      } as unknown as UserAvatarsService,
      { assembleProfile } as unknown as ProfileService,
    );
    deleteObjectSafely.mockResolvedValue(false);

    const profile = await service.uploadAvatar(USER_ID, fakeFile());

    expect(profile.avatarUrl).toBe('/api/profile/avatar?v=1');
    expect(deleteObjectSafely).toHaveBeenCalledWith(
      OLD_KEY,
      PROFILE_AVATAR_CLEANUP_REASONS.REPLACED,
    );
  });
});
