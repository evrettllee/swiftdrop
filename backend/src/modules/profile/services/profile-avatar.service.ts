import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ROW_LOCK_NO_KEY_UPDATE } from '@/common/constants/database.constants';
import { withLockConflict } from '@/common/database/lock-conflict';
import { isAmbiguousCommitError } from '@/common/database/pg-errors';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { clearMulterBuffers } from '@/integrations/media/utils/multer-buffers.util';
import { StorageService } from '@/integrations/storage/services/storage.service';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import {
  PROFILE_AVATAR_CLEANUP_REASONS,
  PROFILE_AVATAR_IMAGE_POLICY,
  PROFILE_LOG_MESSAGES as LOG,
  PROFILE_MESSAGES,
} from '../constants/profile.constants';
import type { ProfileResponse } from '../types/profile.types';
import { uploadNormalizedAvatar } from '../utils/avatar-storage';
import { findActiveProfileRecord, lockActiveProfileUser } from '../utils/profile-queries';
import { ProfileService } from './profile.service';

@Injectable()
export class ProfileAvatarService {
  private readonly logger = new Logger(ProfileAvatarService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly images: ImageProcessingService,
    private readonly storage: StorageService,
    private readonly userAvatars: UserAvatarsService,
    private readonly profileService: ProfileService,
  ) {}

  async uploadAvatar(
    userId: number,
    file: Express.Multer.File | undefined,
  ): Promise<ProfileResponse> {
    if (!file) {
      throw new BadRequestException(PROFILE_MESSAGES.AVATAR_REQUIRED);
    }

    let normalizedBuffer: Buffer = Buffer.alloc(0);
    let normalizedSizeBytes = 0;
    let uploadedKey: string | null = null;

    try {
      await this.ensureActiveUser(userId);
      const normalized = await this.images.process(file.buffer, PROFILE_AVATAR_IMAGE_POLICY);
      normalizedBuffer = normalized.buffer;
      normalizedSizeBytes = normalized.sizeBytes;
      clearMulterBuffers([file]);
      const uploaded = await uploadNormalizedAvatar(this.storage, normalizedBuffer);
      uploadedKey = uploaded.key;
    } finally {
      clearMulterBuffers([file]);
      if (normalizedBuffer.byteLength > 0) {
        normalizedBuffer = Buffer.alloc(0);
      }
    }

    const outcome = await this.persistAvatar(userId, uploadedKey, normalizedSizeBytes);

    if (outcome.previousKey !== null && outcome.previousKey !== uploadedKey) {
      await this.userAvatars.deleteObjectSafely(
        outcome.previousKey,
        PROFILE_AVATAR_CLEANUP_REASONS.REPLACED,
      );
    }

    this.logger.log(`${LOG.AVATAR_UPDATED}: user ${userId}`);

    return this.profileService.assembleProfile(this.db, outcome.updatedUser);
  }

  async removeAvatar(userId: number): Promise<ProfileResponse> {
    const outcome = await withLockConflict(
      () =>
        this.db.transaction(async (tx) => {
          const user = await lockActiveProfileUser(tx, userId, ROW_LOCK_NO_KEY_UPDATE);
          const removedKey = await this.userAvatars.removeInTx(tx, userId);

          return { user: { ...user, avatarUpdatedAt: null }, removedKey };
        }),
      PROFILE_MESSAGES.PROFILE_BUSY,
      () => this.logger.warn(`${LOG.USER_BUSY}: user ${userId}`),
    );

    if (outcome.removedKey !== null) {
      await this.userAvatars.deleteObjectSafely(
        outcome.removedKey,
        PROFILE_AVATAR_CLEANUP_REASONS.REMOVED,
      );
      this.logger.log(`${LOG.AVATAR_REMOVED}: user ${userId}`);
    }

    return this.profileService.assembleProfile(this.db, outcome.user);
  }

  async getOwnAvatarStream(userId: number): Promise<PrivateImageStream> {
    await this.ensureActiveUser(userId);
    const objectKey = await this.userAvatars.findObjectKey(userId);

    if (!objectKey) {
      throw new NotFoundException(PROFILE_MESSAGES.AVATAR_NOT_FOUND);
    }

    return this.userAvatars.streamByObjectKey(objectKey);
  }

  private async persistAvatar(userId: number, objectKey: string, sizeBytes: number) {
    let txWorkFinished = false;
    try {
      return await withLockConflict(
        () =>
          this.db.transaction(async (tx) => {
            const user = await lockActiveProfileUser(tx, userId, ROW_LOCK_NO_KEY_UPDATE);
            const { previousKey, updatedAt } = await this.userAvatars.upsertInTx(
              tx,
              userId,
              objectKey,
              sizeBytes,
              new Date(),
            );
            txWorkFinished = true;

            return { updatedUser: { ...user, avatarUpdatedAt: updatedAt }, previousKey };
          }),
        PROFILE_MESSAGES.PROFILE_BUSY,
        () => this.logger.warn(`${LOG.USER_BUSY}: user ${userId}`),
      );
    } catch (error) {
      if (txWorkFinished && isAmbiguousCommitError(error)) {
        this.logger.warn(`${LOG.AVATAR_COMMIT_UNCERTAIN}: user ${userId}`);
        throw new ServiceUnavailableException(PROFILE_MESSAGES.AVATAR_COMMIT_UNCERTAIN, {
          cause: error,
        });
      }
      await this.userAvatars.deleteObjectSafely(objectKey, PROFILE_AVATAR_CLEANUP_REASONS.ROLLBACK);
      throw error;
    }
  }

  private async ensureActiveUser(userId: number): Promise<void> {
    const user = await findActiveProfileRecord(this.db, userId);

    if (!user) {
      throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
    }
  }
}
