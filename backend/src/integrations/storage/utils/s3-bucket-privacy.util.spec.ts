import { GetBucketPolicyCommand, type S3Client } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import { STORAGE_ERROR_CODE } from '../constants/storage.constants';
import type { StorageConfig } from '../types/storage.types';
import { verifyBucketPolicyPrivate } from './s3-bucket-privacy.util';

const CONFIG: StorageConfig = {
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

function clientReturningPolicy(policy: string): S3Client {
  return {
    send: jest.fn((command: unknown) =>
      command instanceof GetBucketPolicyCommand
        ? Promise.resolve({ Policy: policy })
        : Promise.resolve({}),
    ),
  } as unknown as S3Client;
}

describe('verifyBucketPolicyPrivate', () => {
  const logger = new Logger('VerifyBucketPolicyPrivateSpec');

  it('should reject single-object public policy statements', async () => {
    const client = clientReturningPolicy(
      JSON.stringify({ Statement: { Effect: 'Allow', Principal: '*' } }),
    );

    await expect(verifyBucketPolicyPrivate(client, CONFIG, logger)).rejects.toMatchObject({
      code: STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
    });
  });

  it('should fail closed when a non-empty bucket policy cannot be parsed', async () => {
    const client = clientReturningPolicy('{not-json');

    await expect(verifyBucketPolicyPrivate(client, CONFIG, logger)).rejects.toMatchObject({
      code: STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
    });
  });

  it('should allow private policies and empty policy strings', async () => {
    const emptyClient = clientReturningPolicy('   ');
    const denyClient = clientReturningPolicy(
      JSON.stringify({ Statement: { Effect: 'Deny', Principal: '*' } }),
    );

    await expect(verifyBucketPolicyPrivate(emptyClient, CONFIG, logger)).resolves.toBeUndefined();
    await expect(verifyBucketPolicyPrivate(denyClient, CONFIG, logger)).resolves.toBeUndefined();
  });
});
