import { GetBucketAclCommand, GetBucketPolicyCommand, type S3Client } from '@aws-sdk/client-s3';
import { Logger } from '@nestjs/common';
import { STORAGE_ERROR_CODE } from '../constants/storage.constants';
import type { StorageConfig } from '../types/storage.types';
import { verifyBucketAclPrivate, verifyBucketPolicyPrivate } from './s3-bucket-privacy.util';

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

  it('should reject public object principals such as CanonicalUser and Federated', async () => {
    const canonicalClient = clientReturningPolicy(
      JSON.stringify({ Statement: [{ Effect: 'Allow', Principal: { CanonicalUser: '*' } }] }),
    );
    const federatedClient = clientReturningPolicy(
      JSON.stringify({ Statement: [{ Effect: 'Allow', Principal: { Federated: ['*'] } }] }),
    );

    await expect(verifyBucketPolicyPrivate(canonicalClient, CONFIG, logger)).rejects.toMatchObject({
      code: STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
    });
    await expect(verifyBucketPolicyPrivate(federatedClient, CONFIG, logger)).rejects.toMatchObject({
      code: STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
    });
  });
});

describe('verifyBucketAclPrivate', () => {
  const logger = new Logger('VerifyBucketAclPrivateSpec');

  it('should reject public ACL grants and ignore NotImplemented on RustFS-like endpoints', async () => {
    const publicAclClient = {
      send: jest.fn((command: unknown) =>
        command instanceof GetBucketAclCommand
          ? Promise.resolve({
              Grants: [{ Grantee: { URI: 'http://acs.amazonaws.com/groups/global/AllUsers' } }],
            })
          : Promise.resolve({}),
      ),
    } as unknown as S3Client;

    const unsupportedAclClient = {
      send: jest.fn(() =>
        Promise.reject(Object.assign(new Error('Not implemented'), { name: 'NotImplemented' })),
      ),
    } as unknown as S3Client;

    await expect(verifyBucketAclPrivate(publicAclClient, CONFIG, logger)).rejects.toMatchObject({
      code: STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
    });
    await expect(
      verifyBucketAclPrivate(unsupportedAclClient, CONFIG, logger),
    ).resolves.toBeUndefined();
  });
});
