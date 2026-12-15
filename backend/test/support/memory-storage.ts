import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { StorageGateway } from '@/integrations/storage/contracts/storage.gateway';
import { StorageObjectNotFoundError } from '@/integrations/storage/errors/storage.error';
import type {
  StorageMimeType,
  StorageUploadInput,
} from '@/integrations/storage/types/storage.types';

export function createMemoryStorageGateway(): {
  gateway: StorageGateway;
  objects: Map<string, { buffer: Buffer; mimeType: StorageMimeType }>;
  reset: () => void;
} {
  const objects = new Map<string, { buffer: Buffer; mimeType: StorageMimeType }>();

  const gateway: StorageGateway = {
    isConfigured: () => true,
    ensureBucket: () => Promise.resolve(),
    checkHealth: () => Promise.resolve(true),
    uploadStream: async (input: StorageUploadInput) => {
      const chunks: Buffer[] = [];
      for await (const chunk of input.stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const buffer = Buffer.concat(chunks);
      const mimeType = input.policy.allowedMimeTypes[0];
      const key = `${input.policy.prefix}/${randomUUID()}.webp`;
      objects.set(key, { buffer, mimeType });
      return { key, sizeBytes: buffer.byteLength, contentType: mimeType };
    },
    headObject: (key: string) => {
      const item = objects.get(key);
      if (!item) {
        return Promise.reject(new StorageObjectNotFoundError('missing', key));
      }
      return Promise.resolve({
        key,
        sizeBytes: item.buffer.byteLength,
        contentType: item.mimeType,
      });
    },
    getObjectStream: (key: string) => {
      const item = objects.get(key);
      if (!item) {
        return Promise.reject(new StorageObjectNotFoundError('missing', key));
      }
      return Promise.resolve({
        stream: Readable.from([item.buffer]),
        sizeBytes: item.buffer.byteLength,
        contentType: item.mimeType,
      });
    },
    getSignedDownloadUrl: (key: string) =>
      Promise.resolve({ url: `http://memory/${key}`, expiresInSeconds: 60 }),
    deleteObject: (key: string) => {
      objects.delete(key);
      return Promise.resolve();
    },
  };

  return { gateway, objects, reset: () => objects.clear() };
}
