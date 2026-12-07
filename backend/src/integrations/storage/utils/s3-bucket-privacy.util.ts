import { GetBucketAclCommand, GetBucketPolicyCommand, type S3Client } from '@aws-sdk/client-s3';
import type { Logger } from '@nestjs/common';
import { z } from 'zod';
import {
  STORAGE_ERROR_CODE,
  STORAGE_LOG_MESSAGES,
  STORAGE_MESSAGES,
  STORAGE_PUBLIC_GRANTEE_URI_SUFFIXES,
} from '../constants/storage.constants';
import { StorageOperationError } from '../errors/storage.error';
import type { StorageConfig } from '../types/storage.types';
import { extractS3ErrorCode, isS3NoPolicyError, isS3UnsupportedError } from './s3-error.util';

const POLICY_ALLOW_EFFECT = 'Allow';
const POLICY_WILDCARD_PRINCIPAL = '*';

const policyStatementSchema = z.object({
  Effect: z.string().optional(),
  Principal: z.unknown().optional(),
});

const policyDocumentSchema = z.object({
  Statement: z.union([policyStatementSchema, z.array(policyStatementSchema)]).optional(),
});

function hasWildcardPrincipal(principal: unknown): boolean {
  if (typeof principal === 'string') {
    return principal.includes(POLICY_WILDCARD_PRINCIPAL);
  }

  if (Array.isArray(principal)) {
    return principal.some((item) => hasWildcardPrincipal(item));
  }

  if (typeof principal === 'object' && principal !== null) {
    return Object.values(principal).some((value) => hasWildcardPrincipal(value));
  }

  return false;
}

function parsePolicyStatements(rawPolicy: string) {
  let rawJson: unknown;

  try {
    rawJson = JSON.parse(rawPolicy);
  } catch {
    throw new StorageOperationError(
      STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
      STORAGE_MESSAGES.BUCKET_NOT_PRIVATE,
    );
  }

  const parsed = policyDocumentSchema.safeParse(rawJson);

  if (!parsed.success) {
    throw new StorageOperationError(
      STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
      STORAGE_MESSAGES.BUCKET_NOT_PRIVATE,
    );
  }

  const statements = parsed.data.Statement;

  if (!statements) {
    return [];
  }

  return Array.isArray(statements) ? statements : [statements];
}

export async function verifyBucketPolicyPrivate(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
): Promise<void> {
  try {
    const response = await client.send(new GetBucketPolicyCommand({ Bucket: config.bucket }), {
      abortSignal: AbortSignal.timeout(config.timeoutMs),
    });
    const rawPolicy = response.Policy?.trim();

    if (!rawPolicy) {
      return;
    }

    const statements = parsePolicyStatements(rawPolicy);
    const hasPublicStatement = statements.some(
      (statement) =>
        statement.Effect === POLICY_ALLOW_EFFECT && hasWildcardPrincipal(statement.Principal),
    );

    if (hasPublicStatement) {
      throw new StorageOperationError(
        STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
        STORAGE_MESSAGES.BUCKET_NOT_PRIVATE,
      );
    }
  } catch (error) {
    if (error instanceof StorageOperationError) {
      throw error;
    }

    if (isS3NoPolicyError(error)) {
      return;
    }

    if (isS3UnsupportedError(error)) {
      logger.warn(`${STORAGE_LOG_MESSAGES.POLICY_CHECK_UNSUPPORTED}: ${extractS3ErrorCode(error)}`);
      return;
    }

    throw error;
  }
}

export async function verifyBucketAclPrivate(
  client: S3Client,
  config: StorageConfig,
  logger: Logger,
): Promise<void> {
  try {
    const response = await client.send(new GetBucketAclCommand({ Bucket: config.bucket }), {
      abortSignal: AbortSignal.timeout(config.timeoutMs),
    });
    const hasPublicGrant = (response.Grants ?? []).some((grant) => {
      const uri = grant.Grantee?.URI;
      return (
        typeof uri === 'string' &&
        STORAGE_PUBLIC_GRANTEE_URI_SUFFIXES.some((suffix) => uri.endsWith(suffix))
      );
    });

    if (hasPublicGrant) {
      throw new StorageOperationError(
        STORAGE_ERROR_CODE.BUCKET_NOT_PRIVATE,
        STORAGE_MESSAGES.BUCKET_NOT_PRIVATE,
      );
    }
  } catch (error) {
    if (error instanceof StorageOperationError) {
      throw error;
    }

    if (isS3UnsupportedError(error)) {
      logger.warn(`${STORAGE_LOG_MESSAGES.ACL_CHECK_UNSUPPORTED}: ${extractS3ErrorCode(error)}`);
      return;
    }

    throw error;
  }
}
