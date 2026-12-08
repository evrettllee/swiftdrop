import {
  STORAGE_ERROR_CODE,
  STORAGE_MAGIC_HEADER_BYTES,
  STORAGE_MESSAGES,
} from '../constants/storage.constants';
import { StorageValidationError } from '../errors/storage.error';
import type {
  StorageUploadPolicy,
  ValidatedUploadSink,
  ValidatedUploadSummary,
} from '../types/storage.types';
import { assertAllowedMagicMimeType } from './magic-bytes.util';
import {
  flushFullUploadParts,
  type StreamReadState,
  toUploadBufferChunk,
} from './upload-stream-buffer.util';

async function processStreamChunk(
  rawChunk: unknown,
  state: StreamReadState,
  policy: StorageUploadPolicy,
  sink: ValidatedUploadSink,
): Promise<void> {
  const chunk = toUploadBufferChunk(rawChunk);
  if (chunk.byteLength === 0) {
    return;
  }

  state.totalBytes += chunk.byteLength;
  if (state.totalBytes > policy.maxBytes) {
    throw new StorageValidationError(
      STORAGE_ERROR_CODE.FILE_TOO_LARGE,
      STORAGE_MESSAGES.FILE_TOO_LARGE,
    );
  }

  state.chunks.push(chunk);
  state.bufferedBytes += chunk.byteLength;

  if (state.detectedMimeType === null && state.bufferedBytes >= STORAGE_MAGIC_HEADER_BYTES) {
    const header = Buffer.concat(state.chunks, state.bufferedBytes).subarray(
      0,
      STORAGE_MAGIC_HEADER_BYTES,
    );
    state.detectedMimeType = assertAllowedMagicMimeType(header, policy.allowedMimeTypes);
  }

  await flushFullUploadParts(state, policy, sink);
}

async function finalizeUpload(
  state: StreamReadState,
  policy: StorageUploadPolicy,
  sink: ValidatedUploadSink,
): Promise<ValidatedUploadSummary> {
  if (state.totalBytes === 0) {
    throw new StorageValidationError(STORAGE_ERROR_CODE.EMPTY_FILE, STORAGE_MESSAGES.EMPTY_FILE);
  }

  const remainder = Buffer.concat(state.chunks, state.bufferedBytes);
  const mimeType =
    state.detectedMimeType ??
    assertAllowedMagicMimeType(
      remainder.subarray(0, STORAGE_MAGIC_HEADER_BYTES),
      policy.allowedMimeTypes,
    );

  if (state.multipart === null) {
    await sink.putSingle(mimeType, remainder);
    return { mimeType, sizeBytes: state.totalBytes };
  }

  if (remainder.byteLength > 0) {
    await state.multipart.uploadPart(state.nextPartNumber, remainder);
  }

  await state.multipart.complete();
  return { mimeType, sizeBytes: state.totalBytes };
}

export async function consumeValidatedUploadStream(
  stream: AsyncIterable<unknown>,
  policy: StorageUploadPolicy,
  sink: ValidatedUploadSink,
): Promise<ValidatedUploadSummary> {
  if (
    !Number.isInteger(policy.maxBytes) ||
    policy.maxBytes <= 0 ||
    policy.allowedMimeTypes.length === 0
  ) {
    throw new StorageValidationError(
      STORAGE_ERROR_CODE.INVALID_POLICY,
      STORAGE_MESSAGES.INVALID_POLICY,
    );
  }

  const state: StreamReadState = {
    chunks: [],
    bufferedBytes: 0,
    totalBytes: 0,
    detectedMimeType: null,
    multipart: null,
    nextPartNumber: 1,
  };

  try {
    for await (const rawChunk of stream) {
      await processStreamChunk(rawChunk, state, policy, sink);
    }

    return await finalizeUpload(state, policy, sink);
  } catch (error) {
    if (state.multipart !== null) {
      await state.multipart.abort().catch(() => undefined);
    }

    throw error;
  }
}
