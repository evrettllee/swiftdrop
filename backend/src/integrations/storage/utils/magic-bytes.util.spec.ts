import { STORAGE_ERROR_CODE, STORAGE_MIME_TYPE } from '../constants/storage.constants';
import { StorageValidationError } from '../errors/storage.error';
import { assertAllowedMagicMimeType, detectMagicMimeType } from './magic-bytes.util';

const JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const WEBP_BYTES = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'latin1');

describe('magic-bytes.util', () => {
  it('should detect JPEG, PNG, and WebP signatures', () => {
    expect(detectMagicMimeType(JPEG_BYTES)).toBe(STORAGE_MIME_TYPE.JPEG);
    expect(detectMagicMimeType(PNG_BYTES)).toBe(STORAGE_MIME_TYPE.PNG);
    expect(detectMagicMimeType(WEBP_BYTES)).toBe(STORAGE_MIME_TYPE.WEBP);
  });

  it.each([
    ['empty buffer', Buffer.alloc(0)],
    ['truncated JPEG', Buffer.from([0xff, 0xd8])],
    ['truncated PNG', Buffer.from([0x89, 0x50, 0x4e, 0x47])],
    ['RIFF AVI container', Buffer.from('RIFF\x24\x00\x00\x00AVI ', 'latin1')],
    ['SVG markup', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')],
    ['XML SVG header', Buffer.from('<?xml version="1.0"?><svg></svg>')],
    ['HTML payload', Buffer.from('<!DOCTYPE html><html></html>')],
    ['GIF89a header', Buffer.from('GIF89a\x01\x00\x01\x00\x80\x00')],
    ['PDF header', Buffer.from('%PDF-1.7\n%')],
  ])('should return null for unsupported payload (%s)', (_label, payload) => {
    expect(detectMagicMimeType(payload)).toBeNull();
  });

  it('should reject empty buffers with EMPTY_FILE error', () => {
    expect(() => assertAllowedMagicMimeType(Buffer.alloc(0), [STORAGE_MIME_TYPE.PNG])).toThrow(
      StorageValidationError,
    );

    try {
      assertAllowedMagicMimeType(Buffer.alloc(0), [STORAGE_MIME_TYPE.PNG]);
    } catch (error) {
      expect(error).toMatchObject({ code: STORAGE_ERROR_CODE.EMPTY_FILE });
    }
  });

  it('should reject valid magic signature disallowed by caller policy', () => {
    expect(() => assertAllowedMagicMimeType(PNG_BYTES, [STORAGE_MIME_TYPE.JPEG])).toThrow(
      StorageValidationError,
    );

    try {
      assertAllowedMagicMimeType(PNG_BYTES, [STORAGE_MIME_TYPE.JPEG]);
    } catch (error) {
      expect(error).toMatchObject({ code: STORAGE_ERROR_CODE.UNSUPPORTED_FILE_TYPE });
    }
  });
});
