import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetBucketAclCommand,
  GetBucketPolicyCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from '@aws-sdk/client-s3';
import { Readable } from 'node:stream';
import { STORAGE_ERROR_CODE, STORAGE_MIME_TYPE } from '../constants/storage.constants';
import {
  StorageObjectNotFoundError,
  StorageOperationError,
  StorageUnavailableError,
  StorageValidationError,
} from '../errors/storage.error';
import type { StorageConfig } from '../types/storage.types';
import { S3StorageAdapter } from './s3-storage.adapter';

const BASE_CONFIG: StorageConfig = {
  endpoint: 'http://localhost:9000',
  region: 'us-east-1',
  bucket: 'swiftdrop-test',
  accessKey: 'swiftdrop',
  secretKey: 'swiftdrop123',
  forcePathStyle: true,
  timeoutMs: 10_000,
  signedUrlTtlSeconds: 60,
  isProduction: false,
};

function createClientMock(send: jest.Mock, destroy: jest.Mock = jest.fn()): S3Client {
  return { send, destroy } as unknown as S3Client;
}

describe('S3StorageAdapter', () => {
  it('should verify existing bucket and refuse bucket creation in production', async () => {
    const send = jest
      .fn()
      .mockRejectedValue({ name: 'NotFound', $metadata: { httpStatusCode: 404 } });
    const adapter = new S3StorageAdapter(createClientMock(send), {
      ...BASE_CONFIG,
      isProduction: true,
    });

    await expect(adapter.ensureBucket()).rejects.toBeInstanceOf(StorageUnavailableError);
    expect(send.mock.calls[0][0]).toBeInstanceOf(HeadBucketCommand);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('should reject bucket when public bucket policy or AllUsers ACL is detected', async () => {
    const send = jest.fn().mockImplementation((command: unknown) => {
      if (command instanceof GetBucketPolicyCommand) {
        return Promise.resolve({
          Policy: JSON.stringify({ Statement: [{ Effect: 'Allow', Principal: '*' }] }),
        });
      }
      return Promise.resolve({});
    });
    const adapter = new S3StorageAdapter(createClientMock(send), BASE_CONFIG);

    await expect(adapter.ensureBucket()).rejects.toMatchObject({
      code: STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
    });

    const aclSend = jest.fn().mockImplementation((command: unknown) => {
      if (command instanceof GetBucketPolicyCommand) {
        return Promise.reject({ name: 'NoSuchBucketPolicy' });
      }
      if (command instanceof GetBucketAclCommand) {
        return Promise.resolve({
          Grants: [{ Grantee: { URI: 'http://acs.amazonaws.com/groups/global/AllUsers' } }],
        });
      }
      return Promise.resolve({});
    });
    const aclAdapter = new S3StorageAdapter(createClientMock(aclSend), BASE_CONFIG);

    await expect(aclAdapter.ensureBucket()).rejects.toBeInstanceOf(StorageOperationError);
  });

  it('should create private bucket in dev/test when missing and ignore NoSuchBucketPolicy', async () => {
    const send = jest.fn().mockImplementation((command: unknown) => {
      if (command instanceof HeadBucketCommand) {
        return Promise.reject({ name: 'NotFound', $metadata: { httpStatusCode: 404 } });
      }
      if (command instanceof CreateBucketCommand) {
        return Promise.resolve({});
      }
      if (command instanceof GetBucketPolicyCommand) {
        return Promise.reject({ name: 'NoSuchBucketPolicy', $metadata: { httpStatusCode: 404 } });
      }
      if (command instanceof GetBucketAclCommand) {
        return Promise.resolve({ Grants: [] });
      }
      return Promise.resolve({});
    });
    const adapter = new S3StorageAdapter(createClientMock(send), BASE_CONFIG);

    await expect(adapter.ensureBucket()).resolves.toBeUndefined();
    expect(send.mock.calls[1][0]).toBeInstanceOf(CreateBucketCommand);
  });

  it('should upload private object with server key and detected MIME type without ACL', async () => {
    const jpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const send = jest.fn().mockResolvedValue({ ETag: '"etag-1"' });
    const adapter = new S3StorageAdapter(createClientMock(send), BASE_CONFIG);

    const metadata = await adapter.uploadStream({
      stream: Readable.from([jpeg]),
      policy: { prefix: 'chat/orders', allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG], maxBytes: 1024 },
    });

    const command = send.mock.calls[0][0] as PutObjectCommand;
    expect(command).toBeInstanceOf(PutObjectCommand);
    expect(command.input.ACL).toBeUndefined();
    expect(command.input.ContentType).toBe(STORAGE_MIME_TYPE.JPEG);
    expect(command.input.ContentDisposition).toBe('attachment');
    expect(metadata.key).toMatch(/^chat\/orders\/\d{4}\/\d{2}\/.+\.jpg$/);
    expect(metadata.sizeBytes).toBe(jpeg.byteLength);
  });

  it('should map missing object on head/get and treat missing delete as idempotent', async () => {
    const send = jest
      .fn()
      .mockRejectedValue({ name: 'NoSuchKey', $metadata: { httpStatusCode: 404 } });
    const destroy = jest.fn();
    const adapter = new S3StorageAdapter(createClientMock(send, destroy), BASE_CONFIG);

    await expect(adapter.headObject('chat/missing.jpg')).rejects.toBeInstanceOf(
      StorageObjectNotFoundError,
    );
    await expect(adapter.getObjectStream('chat/missing.jpg')).rejects.toBeInstanceOf(
      StorageObjectNotFoundError,
    );
    await expect(adapter.deleteObject('chat/missing.jpg')).resolves.toBeUndefined();
    expect(send.mock.calls[0][0]).toBeInstanceOf(HeadObjectCommand);
    expect(send.mock.calls[1][0]).toBeInstanceOf(GetObjectCommand);
    expect(send.mock.calls[2][0]).toBeInstanceOf(DeleteObjectCommand);

    adapter.onApplicationShutdown();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it('should reject out-of-bounds signed URL TTL values', async () => {
    const adapter = new S3StorageAdapter(createClientMock(jest.fn()), BASE_CONFIG);

    await expect(adapter.getSignedDownloadUrl('chat/a.jpg', 0)).rejects.toBeInstanceOf(
      StorageValidationError,
    );
    await expect(adapter.getSignedDownloadUrl('chat/a.jpg', 301)).rejects.toBeInstanceOf(
      StorageValidationError,
    );
  });
});
