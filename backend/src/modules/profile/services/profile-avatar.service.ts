import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Readable } from 'node:stream';
import { ROW_LOCK_NO_KEY_UPDATE } from '@/common/constants/database.constants';
import { withLockConflict } from '@/common/database/lock-conflict';
import { isAmbiguousCommitError } from '@/common/database/pg-errors';
import { DRIZZLE } from '@/database/database.constants';
import type { Database } from '@/database/database.module';
import { ImageProcessingService } from '@/integrations/media/services/image-processing.service';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { StorageError } from '@/integrations/storage/errors/storage.error';
import { StorageService } from '@/integrations/storage/services/storage.service';
import type { StoredObjectMetadata } from '@/integrations/storage/types/storage.types';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';
import { UserAvatarsService } from '@/modules/users/services/user-avatars.service';
import {
  PROFILE_AVATAR_CLEANUP_REASONS,
  PROFILE_AVATAR_IMAGE_POLICY,
  PROFILE_AVATAR_MAX_OUTPUT_BYTES,
  PROFILE_AVATAR_STORAGE_PREFIX,
  PROFILE_LOG_MESSAGES as LOG,
  PROFILE_MESSAGES,
} from '../constants/profile.constants';
import type { ProfileResponse } from '../types/profile.types';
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

    await this.ensureActiveUser(userId);
    const normalized = await this.images.process(file.buffer, PROFILE_AVATAR_IMAGE_POLICY);
    file.buffer = Buffer.alloc(0);
    const uploaded = await this.uploadNormalizedAvatar(normalized.buffer);
    const outcome = await this.persistAvatar(userId, uploaded.key, normalized.sizeBytes);

    if (outcome.previousKey !== null && outcome.previousKey !== uploaded.key) {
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

  private async uploadNormalizedAvatar(buffer: Buffer): Promise<StoredObjectMetadata> {
    try {
      return await this.storage.uploadStream({
        stream: Readable.from([buffer]),
        policy: {
          prefix: PROFILE_AVATAR_STORAGE_PREFIX,
          allowedMimeTypes: [STORAGE_MIME_TYPE.WEBP],
          maxBytes: PROFILE_AVATAR_MAX_OUTPUT_BYTES,
        },
      });
    } catch (error) {
      if (error instanceof StorageError) {
        throw new ServiceUnavailableException(PROFILE_MESSAGES.AVATAR_STORAGE_UNAVAILABLE);
      }

      throw error;
    }
  }
}
