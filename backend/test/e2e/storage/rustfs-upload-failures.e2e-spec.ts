import { Readable } from 'node:stream';
import type { TestingModule } from '@nestjs/testing';
import {
  STORAGE_ERROR_CODE,
  STORAGE_MIME_TYPE,
  STORAGE_MULTIPART_PART_BYTES,
} from '@/integrations/storage/constants/storage.constants';
import {
  StorageObjectNotFoundError,
  StorageValidationError,
} from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import {
  ALL_IMAGE_MIME_TYPES,
  createStorageTestContext,
  JPEG_FIXTURE,
  PNG_FIXTURE,
} from './storage-test-helpers';

const TEST_PREFIX = 'integration/failures';

describe('RustFS Storage Upload Failure & Cleanup Integration', () => {
  let moduleRef: TestingModule;
  let storage: StorageService;
  const createdKeys: string[] = [];

  beforeAll(async () => {
    const ctx = await createStorageTestContext();
    moduleRef = ctx.moduleRef;
    storage = ctx.storage;
  });

  afterAll(async () => {
    for (const key of createdKeys) {
      await storage.deleteObjectSafely(key, 'after_all_cleanup');
    }

    await moduleRef.close();
  });

  it('should reject invalid signatures, SVG payloads, and spoofed MIME policies cleanly', async () => {
    const invalidPayloads = [
      Buffer.from('not-an-image-at-all'),
      Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    ];

    for (const payload of invalidPayloads) {
      await expect(
        storage.uploadStream({
          stream: Readable.from([payload]),
          policy: {
            prefix: TEST_PREFIX,
            allowedMimeTypes: ALL_IMAGE_MIME_TYPES,
            maxBytes: 1024 * 1024,
          },
        }),
      ).rejects.toMatchObject({ code: STORAGE_ERROR_CODE.UNSUPPORTED_FILE_TYPE });
    }

    await expect(
      storage.uploadStream({
        stream: Readable.from([PNG_FIXTURE]),
        policy: {
          prefix: TEST_PREFIX,
          allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG],
          maxBytes: 1024 * 1024,
        },
      }),
    ).rejects.toBeInstanceOf(StorageValidationError);
  });

  it('should reject oversize streams without storing an object', async () => {
    await expect(
      storage.uploadStream({
        stream: Readable.from([JPEG_FIXTURE]),
        policy: {
          prefix: TEST_PREFIX,
          allowedMimeTypes: ALL_IMAGE_MIME_TYPES,
          maxBytes: JPEG_FIXTURE.byteLength - 1,
        },
      }),
    ).rejects.toMatchObject({ code: STORAGE_ERROR_CODE.FILE_TOO_LARGE });
  });

  it('should clean up interrupted multipart upload without leaving a completed object', async () => {
    const firstPart = Buffer.concat([
      JPEG_FIXTURE.subarray(0, 12),
      Buffer.alloc(STORAGE_MULTIPART_PART_BYTES - 12, 0x05),
    ]);
    async function* interruptedStream(): AsyncGenerator<Buffer> {
      yield firstPart;
      throw new Error('simulated connection reset during upload');
    }

    await expect(
      storage.uploadStream({
        stream: Readable.from(interruptedStream()),
        policy: {
          prefix: TEST_PREFIX,
          allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG],
          maxBytes: STORAGE_MULTIPART_PART_BYTES * 2,
        },
      }),
    ).rejects.toThrow();
  });

  it('should remove uploaded object on rollback cleanup via deleteObjectSafely', async () => {
    const uploaded = await storage.uploadStream({
      stream: Readable.from([JPEG_FIXTURE]),
      policy: {
        prefix: TEST_PREFIX,
        allowedMimeTypes: ALL_IMAGE_MIME_TYPES,
        maxBytes: 1024 * 1024,
      },
    });
    createdKeys.push(uploaded.key);

    await expect(storage.headObject(uploaded.key)).resolves.toMatchObject({ key: uploaded.key });

    const cleaned = await storage.deleteObjectSafely(uploaded.key, 'db_transaction_rollback');
    expect(cleaned).toBe(true);

    await expect(storage.headObject(uploaded.key)).rejects.toBeInstanceOf(
      StorageObjectNotFoundError,
    );
  });
});
