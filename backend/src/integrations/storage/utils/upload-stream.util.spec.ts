import { Readable } from 'node:stream';
import {
  STORAGE_ERROR_CODE,
  STORAGE_MIME_TYPE,
  STORAGE_MULTIPART_PART_BYTES,
} from '../constants/storage.constants';
import { StorageValidationError } from '../errors/storage.error';
import { consumeValidatedUploadStream } from './upload-stream.util';

const JPEG_PREFIX = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const PNG_PREFIX = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

describe('upload-stream.util', () => {
  it('should upload small valid stream via single-object sink with actual byte size', async () => {
    const payload = Buffer.concat([JPEG_PREFIX, Buffer.alloc(100, 0xab)]);
    const putSingle = jest.fn().mockResolvedValue(undefined);
    const startMultipart = jest.fn();

    const result = await consumeValidatedUploadStream(
      Readable.from([payload.subarray(0, 6), payload.subarray(6)]),
      { prefix: 'chat/orders', allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG], maxBytes: 1024 },
      { putSingle, startMultipart },
    );

    expect(result).toEqual({ mimeType: STORAGE_MIME_TYPE.JPEG, sizeBytes: payload.byteLength });
    expect(putSingle).toHaveBeenCalledWith(STORAGE_MIME_TYPE.JPEG, payload);
    expect(startMultipart).not.toHaveBeenCalled();
  });

  it('should stream payloads larger than one multipart part cleanly and complete', async () => {
    const totalSize = STORAGE_MULTIPART_PART_BYTES + 256;
    const payload = Buffer.concat([
      PNG_PREFIX,
      Buffer.alloc(totalSize - PNG_PREFIX.byteLength, 0x01),
    ]);
    const uploadPart = jest.fn().mockResolvedValue(undefined);
    const complete = jest.fn().mockResolvedValue(undefined);
    const abort = jest.fn().mockResolvedValue(undefined);

    const summary = await consumeValidatedUploadStream(
      Readable.from([payload.subarray(0, 3_000_000), payload.subarray(3_000_000)]),
      {
        prefix: 'chat/orders',
        allowedMimeTypes: [STORAGE_MIME_TYPE.PNG],
        maxBytes: totalSize + 10,
      },
      {
        putSingle: jest.fn(),
        startMultipart: jest.fn().mockResolvedValue({ uploadPart, complete, abort }),
      },
    );

    expect(summary).toEqual({ mimeType: STORAGE_MIME_TYPE.PNG, sizeBytes: totalSize });
    expect(uploadPart).toHaveBeenCalledTimes(2);
    expect(uploadPart.mock.calls[0][0]).toBe(1);
    expect((uploadPart.mock.calls[0][1] as Buffer).byteLength).toBe(STORAGE_MULTIPART_PART_BYTES);
    expect(uploadPart.mock.calls[1][0]).toBe(2);
    expect((uploadPart.mock.calls[1][1] as Buffer).byteLength).toBe(256);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(abort).not.toHaveBeenCalled();
  });

  it('should reject oversize stream and abort active multipart upload', async () => {
    const abort = jest.fn().mockResolvedValue(undefined);
    const uploadPart = jest.fn().mockResolvedValue(undefined);
    const maxBytes = STORAGE_MULTIPART_PART_BYTES + 100;
    const chunkOne = Buffer.concat([
      JPEG_PREFIX,
      Buffer.alloc(STORAGE_MULTIPART_PART_BYTES - JPEG_PREFIX.byteLength, 0x01),
    ]);
    const chunkTwo = Buffer.alloc(200, 0x02);

    await expect(
      consumeValidatedUploadStream(
        Readable.from([chunkOne, chunkTwo]),
        { prefix: 'chat/orders', allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG], maxBytes },
        {
          putSingle: jest.fn(),
          startMultipart: jest.fn().mockResolvedValue({ uploadPart, complete: jest.fn(), abort }),
        },
      ),
    ).rejects.toMatchObject({ code: STORAGE_ERROR_CODE.FILE_TOO_LARGE });

    expect(abort).toHaveBeenCalledTimes(1);
  });

  it('should reject empty stream and spoofed SVG stream before touching sink', async () => {
    const putSingle = jest.fn();

    await expect(
      consumeValidatedUploadStream(
        Readable.from([]),
        { prefix: 'chat', allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG], maxBytes: 1024 },
        { putSingle, startMultipart: jest.fn() },
      ),
    ).rejects.toMatchObject({ code: STORAGE_ERROR_CODE.EMPTY_FILE });

    await expect(
      consumeValidatedUploadStream(
        Readable.from([Buffer.from('<svg onload=alert(1)></svg>')]),
        {
          prefix: 'chat',
          allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG, STORAGE_MIME_TYPE.PNG],
          maxBytes: 1024,
        },
        { putSingle, startMultipart: jest.fn() },
      ),
    ).rejects.toBeInstanceOf(StorageValidationError);

    expect(putSingle).not.toHaveBeenCalled();
  });

  it('should abort multipart session when source stream errors mid-transfer', async () => {
    const abort = jest.fn().mockResolvedValue(undefined);
    async function* failingStream(): AsyncGenerator<Buffer> {
      yield Buffer.concat([
        JPEG_PREFIX,
        Buffer.alloc(STORAGE_MULTIPART_PART_BYTES - JPEG_PREFIX.byteLength, 0x01),
      ]);
      throw new Error('upstream aborted');
    }

    await expect(
      consumeValidatedUploadStream(
        failingStream(),
        {
          prefix: 'chat',
          allowedMimeTypes: [STORAGE_MIME_TYPE.JPEG],
          maxBytes: STORAGE_MULTIPART_PART_BYTES * 2,
        },
        {
          putSingle: jest.fn(),
          startMultipart: jest.fn().mockResolvedValue({
            uploadPart: jest.fn().mockResolvedValue(undefined),
            complete: jest.fn(),
            abort,
          }),
        },
      ),
    ).rejects.toThrow('upstream aborted');

    expect(abort).toHaveBeenCalledTimes(1);
  });
});
