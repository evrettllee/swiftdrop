import { Readable } from 'node:stream';
import type { TestingModule } from '@nestjs/testing';
import { STORAGE_MIME_TYPE } from '@/integrations/storage/constants/storage.constants';
import {
  StorageObjectNotFoundError,
  StorageValidationError,
} from '@/integrations/storage/errors/storage.error';
import type { StorageService } from '@/integrations/storage/services/storage.service';
import {
  ALL_IMAGE_MIME_TYPES,
  collectReadableBytes,
  createStorageTestContext,
  JPEG_FIXTURE,
  PNG_FIXTURE,
  WEBP_FIXTURE,
} from './storage-test-helpers';

const TEST_PREFIX = 'integration/smoke';
const SIGNED_URL_EXPIRE_DELAY_MS = 2100;

describe('RustFS Storage Integration', () => {
  let moduleRef: TestingModule;
  let storage: StorageService;
  let endpoint: string;
  let bucket: string;
  const createdKeys: string[] = [];

  beforeAll(async () => {
    const ctx = await createStorageTestContext();
    moduleRef = ctx.moduleRef;
    storage = ctx.storage;
    endpoint = ctx.endpoint;
    bucket = ctx.bucket;
  });

  afterAll(async () => {
    for (const key of createdKeys) {
      await storage.deleteObjectSafely(key, 'after_all_cleanup');
    }

    await moduleRef.close();
  });

  it('should connect to configured RustFS endpoint and verify private bucket idempotently', async () => {
    expect(storage.isConfigured()).toBe(true);
    await expect(storage.ensureBucket()).resolves.toBeUndefined();
    await expect(storage.ensureBucket()).resolves.toBeUndefined();
  });

  it.each([
    ['JPEG', JPEG_FIXTURE, STORAGE_MIME_TYPE.JPEG],
    ['PNG', PNG_FIXTURE, STORAGE_MIME_TYPE.PNG],
    ['WebP', WEBP_FIXTURE, STORAGE_MIME_TYPE.WEBP],
  ])(
    'should upload, inspect metadata, stream privately, reject anonymous GET, sign, and delete %s',
    async (_label, fixture, expectedMime) => {
      const uploaded = await storage.uploadStream({
        stream: Readable.from([fixture]),
        policy: {
          prefix: TEST_PREFIX,
          allowedMimeTypes: ALL_IMAGE_MIME_TYPES,
          maxBytes: 1024 * 1024,
        },
      });
      createdKeys.push(uploaded.key);

      expect(uploaded.contentType).toBe(expectedMime);
      expect(uploaded.sizeBytes).toBe(fixture.byteLength);

      const head = await storage.headObject(uploaded.key);
      expect(head).toMatchObject({
        key: uploaded.key,
        sizeBytes: fixture.byteLength,
        contentType: expectedMime,
      });

      const privateObject = await storage.getObjectStream(uploaded.key);
      const streamedBytes = await collectReadableBytes(privateObject.stream);
      expect(privateObject.contentType).toBe(expectedMime);
      expect(streamedBytes.equals(fixture)).toBe(true);

      const anonymousResponse = await fetch(`${endpoint}/${bucket}/${uploaded.key}`);
      expect(anonymousResponse.ok).toBe(false);
      expect(anonymousResponse.status).toBe(403);

      const signed = await storage.getSignedDownloadUrl(uploaded.key, 15);
      expect(signed.expiresInSeconds).toBe(15);
      expect(signed.url).toContain('X-Amz-Expires=15');

      const signedResponse = await fetch(signed.url);
      expect(signedResponse.status).toBe(200);
      const signedBytes = Buffer.from(await signedResponse.arrayBuffer());
      expect(signedBytes.equals(fixture)).toBe(true);

      await storage.deleteObject(uploaded.key);
      await expect(storage.deleteObject(uploaded.key)).resolves.toBeUndefined();
      await expect(storage.headObject(uploaded.key)).rejects.toBeInstanceOf(
        StorageObjectNotFoundError,
      );
      await expect(storage.getObjectStream(uploaded.key)).rejects.toBeInstanceOf(
        StorageObjectNotFoundError,
      );
    },
  );

  it('should enforce signed URL TTL bounds and expire after TTL elapses', async () => {
    const uploaded = await storage.uploadStream({
      stream: Readable.from([PNG_FIXTURE]),
      policy: {
        prefix: TEST_PREFIX,
        allowedMimeTypes: [STORAGE_MIME_TYPE.PNG],
        maxBytes: 1024 * 1024,
      },
    });
    createdKeys.push(uploaded.key);

    await expect(storage.getSignedDownloadUrl(uploaded.key, 0)).rejects.toBeInstanceOf(
      StorageValidationError,
    );
    await expect(storage.getSignedDownloadUrl(uploaded.key, 301)).rejects.toBeInstanceOf(
      StorageValidationError,
    );

    const shortSigned = await storage.getSignedDownloadUrl(uploaded.key, 1);
    await new Promise((resolve) => setTimeout(resolve, SIGNED_URL_EXPIRE_DELAY_MS));

    const expiredResponse = await fetch(shortSigned.url);
    expect(expiredResponse.ok).toBe(false);
    expect(expiredResponse.status).toBe(403);
  });

  it('should fail with StorageObjectNotFoundError for missing keys on head and get', async () => {
    const missingKey = `${TEST_PREFIX}/missing-object-check.png`;

    await expect(storage.headObject(missingKey)).rejects.toBeInstanceOf(StorageObjectNotFoundError);
    await expect(storage.getObjectStream(missingKey)).rejects.toBeInstanceOf(
      StorageObjectNotFoundError,
    );
  });
});
