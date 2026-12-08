import { ServiceUnavailableException } from '@nestjs/common';
import { Readable } from 'node:stream';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import { StorageError } from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import type { StoredObjectMetadata } from '@/integrations/storage/types/storage.types';
import {
  PROFILE_AVATAR_MAX_OUTPUT_BYTES,
  PROFILE_AVATAR_STORAGE_PREFIX,
  PROFILE_MESSAGES,
} from '../constants/profile.constants';

export async function uploadNormalizedAvatar(
  storage: StorageService,
  buffer: Buffer,
): Promise<StoredObjectMetadata> {
  try {
    return await storage.uploadStream({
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
