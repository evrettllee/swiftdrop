import {
  STORAGE_ERROR_CODE,
  STORAGE_MAGIC_HEADER_BYTES,
  STORAGE_MESSAGES,
  STORAGE_MULTIPART_PART_BYTES,
} from '../constants/storage.constants';
import { StorageValidationError } from '../errors/storage.error';
import type {
  MultipartSession,
  StorageMimeType,
  StorageUploadPolicy,
  ValidatedUploadSink,
} from '../types/storage.types';
import { assertAllowedMagicMimeType } from './magic-bytes.util';

export type StreamReadState = {
  chunks: Buffer[];
  bufferedBytes: number;
  totalBytes: number;
  detectedMimeType: StorageMimeType | null;
  multipart: MultipartSession | null;
  nextPartNumber: number;
};

export function toUploadBufferChunk(chunk: unknown): Buffer {
  if (Buffer.isBuffer(chunk)) {
    return chunk;
  }

  if (chunk instanceof Uint8Array) {
    return Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  }

  if (typeof chunk === 'string') {
    return Buffer.from(chunk);
  }

  throw new StorageValidationError(
    STORAGE_ERROR_CODE.UPLOAD_FAILED,
    STORAGE_MESSAGES.UPLOAD_FAILED,
  );
}

export async function flushFullUploadParts(
  state: StreamReadState,
  policy: StorageUploadPolicy,
  sink: ValidatedUploadSink,
): Promise<void> {
  if (state.bufferedBytes < STORAGE_MULTIPART_PART_BYTES) {
    return;
  }

  const combined = Buffer.concat(state.chunks, state.bufferedBytes);
  state.detectedMimeType ??= assertAllowedMagicMimeType(
    combined.subarray(0, STORAGE_MAGIC_HEADER_BYTES),
    policy.allowedMimeTypes,
  );
  state.multipart ??= await sink.startMultipart(state.detectedMimeType);

  let offset = 0;
  while (combined.byteLength - offset >= STORAGE_MULTIPART_PART_BYTES) {
    await state.multipart.uploadPart(
      state.nextPartNumber,
      combined.subarray(offset, offset + STORAGE_MULTIPART_PART_BYTES),
    );
    state.nextPartNumber += 1;
    offset += STORAGE_MULTIPART_PART_BYTES;
  }

  const remainder = combined.subarray(offset);
  state.chunks = remainder.byteLength > 0 ? [remainder] : [];
  state.bufferedBytes = remainder.byteLength;
}
