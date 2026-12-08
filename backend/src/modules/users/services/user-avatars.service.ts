import { Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { userAvatars } from '@/database/schema';
import type { PrivateImageStream } from '@/integrations/media/utils/http-image-stream.util';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { StorageObjectNotFoundError } from '@/integrations/storage/errors/storage.error';
import { StorageService } from '@/integrations/storage/services/storage.service';
import { USERS_ERROR_MESSAGES } from '../constants/users.constants';

const AVATAR_DOWNLOAD_FILENAME = 'avatar.webp';

@Injectable()
export class UserAvatarsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly storage: StorageService,
  ) {}

  async findObjectKey(
    userId: number,
    executor: Database | Transaction = this.db,
  ): Promise<string | null> {
    const [row] = await executor
      .select({ objectKey: userAvatars.objectKey })
      .from(userAvatars)
      .where(eq(userAvatars.userId, userId))
      .limit(SINGLE_ROW_LIMIT);

    return row?.objectKey ?? null;
  }

  async upsertInTx(
    tx: Transaction,
    userId: number,
    objectKey: string,
    sizeBytes: number,
    now: Date,
  ): Promise<{ previousKey: string | null; updatedAt: Date }> {
    const previousKey = await this.findObjectKey(userId, tx);
    const [saved] = await tx
      .insert(userAvatars)
      .values({ userId, objectKey, sizeBytes, createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: userAvatars.userId,
        set: { objectKey, sizeBytes, updatedAt: now },
      })
      .returning({ updatedAt: userAvatars.updatedAt });

    return { previousKey, updatedAt: saved?.updatedAt ?? now };
  }

  async removeInTx(tx: Transaction, userId: number): Promise<string | null> {
    const [removed] = await tx
      .delete(userAvatars)
      .where(eq(userAvatars.userId, userId))
      .returning({ objectKey: userAvatars.objectKey });

    return removed?.objectKey ?? null;
  }

  async streamByObjectKey(objectKey: string): Promise<PrivateImageStream> {
    try {
      const object = await this.storage.getObjectStream(objectKey);

      return {
        stream: object.stream,
        contentType: STORAGE_MIME_TYPE.WEBP,
        sizeBytes: object.sizeBytes,
        filename: AVATAR_DOWNLOAD_FILENAME,
      };
    } catch (error) {
      if (error instanceof StorageObjectNotFoundError) {
        throw new NotFoundException(USERS_ERROR_MESSAGES.AVATAR_NOT_FOUND);
      }

      throw new ServiceUnavailableException(USERS_ERROR_MESSAGES.AVATAR_STORAGE_UNAVAILABLE);
    }
  }

  deleteObjectSafely(objectKey: string, reason: string): Promise<boolean> {
    return this.storage.deleteObjectSafely(objectKey, reason);
  }
}
