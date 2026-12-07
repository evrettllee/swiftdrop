import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ROLE } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import type { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { StorageError } from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import type { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import { queueDatabase } from '@test/support/queue-database';
import { PROFILE_AVATAR_CLEANUP_REASONS } from '../constants/profile.constants';
import type { ProfileResponse } from '../types/profile.types';
import { ProfileAvatarService } from './profile-avatar.service';
import type { ProfileService } from './profile.service';

const { REMOVED, REPLACED, ROLLBACK } = PROFILE_AVATAR_CLEANUP_REASONS;
const USER_ID = 11;
const NEW_KEY = 'avatars/new-key.webp';
const OLD_KEY = 'avatars/old-key.webp';
const SIZE_BYTES = 4096;

function activeProfileRow(isBlocked = false) {
  const now = new Date('2026-11-30T10:00:00.000Z');
  const user = {
    userId: USER_ID,
    roleId: 1,
    firstName: 'Иван',
    lastName: 'Петров',
    email: 'ivan@example.com',
    passwordHash: 'hash',
    phone: '+375291234567',
    isBlocked,
    emailVerifiedAt: now,
    deletedAt: null,
    lastLoginAt: now,
    sessionsValidAfter: now,
    createdAt: now,
  };

  return { user, roleName: ROLE.CLIENT, avatarUpdatedAt: null };
}

const fakeFile = (): Express.Multer.File =>
  ({ buffer: Buffer.from('raw-image') }) as Express.Multer.File;

describe('ProfileAvatarService', () => {
  const processImage = jest.fn();
  const uploadStream = jest.fn();
  const findObjectKey = jest.fn();
  const upsertInTx = jest.fn();
  const removeInTx = jest.fn();
  const streamByObjectKey = jest.fn();
  const deleteObjectSafely = jest.fn<Promise<boolean>, [string, string]>();
  const assembleProfile = jest.fn<Promise<ProfileResponse>, [unknown, unknown]>();

  function createService(rows: unknown[][], failTx = false) {
    const fake = queueDatabase(rows);
    const db = {
      select: (...args: Parameters<Database['select']>) => fake.db.select(...args),
      transaction: failTx
        ? () => Promise.reject(new Error('db write failure'))
        : <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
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
    deleteObjectSafely.mockResolvedValue(true);
    assembleProfile.mockResolvedValue({ avatarUrl: '/api/profile/avatar?v=1' } as ProfileResponse);
  });

  it('should throw BadRequestException when file is missing', async () => {
    const service = createService([]);

    await expect(service.uploadAvatar(USER_ID, undefined)).rejects.toThrow(BadRequestException);
  });

  it('should throw UnauthorizedException when uploading user is blocked or missing', async () => {
    const missingService = createService([[]]);
    const blockedService = createService([[activeProfileRow(true)]]);

    await expect(missingService.uploadAvatar(USER_ID, fakeFile())).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(blockedService.uploadAvatar(USER_ID, fakeFile())).rejects.toThrow(
      UnauthorizedException,
    );
    expect(processImage).not.toHaveBeenCalled();
  });

  it('should delete old object on replacement and keep newly uploaded object on post-commit error', async () => {
    const service = createService([[activeProfileRow()], [activeProfileRow()]]);
    upsertInTx.mockResolvedValue({ previousKey: OLD_KEY, updatedAt: new Date() });
    assembleProfile.mockRejectedValueOnce(new Error('readback error'));

    await expect(service.uploadAvatar(USER_ID, fakeFile())).rejects.toThrow('readback error');

    expect(deleteObjectSafely).toHaveBeenCalledWith(OLD_KEY, REPLACED);
    expect(deleteObjectSafely).not.toHaveBeenCalledWith(NEW_KEY, ROLLBACK);
  });

  it('should delete uploaded object when DB transaction fails', async () => {
    const service = createService([[activeProfileRow()]], true);

    await expect(service.uploadAvatar(USER_ID, fakeFile())).rejects.toThrow('db write failure');

    expect(deleteObjectSafely).toHaveBeenCalledWith(NEW_KEY, ROLLBACK);
  });

  it('should map StorageError during upload to ServiceUnavailableException and clear buffers', async () => {
    const service = createService([[activeProfileRow()]]);
    const file = fakeFile();
    uploadStream.mockRejectedValue(new StorageError('s3 down', 'UPLOAD_FAILED'));

    await expect(service.uploadAvatar(USER_ID, file)).rejects.toThrow(ServiceUnavailableException);
    expect(file.buffer.byteLength).toBe(0);
  });

  it('should clear multer buffer even when processing rejects', async () => {
    const service = createService([[activeProfileRow()]]);
    const file = fakeFile();
    processImage.mockRejectedValueOnce(new BadRequestException('invalid image'));

    await expect(service.uploadAvatar(USER_ID, file)).rejects.toThrow(BadRequestException);
    expect(file.buffer.byteLength).toBe(0);
  });

  it('should remove avatar idempotently and clean up old object only when present', async () => {
    const service = createService([[activeProfileRow()], [activeProfileRow()]]);
    removeInTx.mockResolvedValueOnce(null).mockResolvedValueOnce(OLD_KEY);

    await service.removeAvatar(USER_ID);
    expect(deleteObjectSafely).not.toHaveBeenCalled();

    await service.removeAvatar(USER_ID);
    expect(deleteObjectSafely).toHaveBeenCalledWith(OLD_KEY, REMOVED);
  });

  it('should throw NotFoundException when own avatar row does not exist', async () => {
    const service = createService([[activeProfileRow()]]);
    findObjectKey.mockResolvedValue(null);

    await expect(service.getOwnAvatarStream(USER_ID)).rejects.toThrow(NotFoundException);
  });
});
