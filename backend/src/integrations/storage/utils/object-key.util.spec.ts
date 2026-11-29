import { STORAGE_ERROR_CODE, STORAGE_MIME_TYPE } from '../constants/storage.constants';
import { StorageValidationError } from '../errors/storage.error';
import {
  assertValidKeyPrefix,
  assertValidObjectKey,
  generateOpaqueObjectKey,
  sanitizeUrlForLog,
} from './object-key.util';

describe('object-key.util', () => {
  it('should generate opaque server keys partitioned by prefix and UTC year/month', () => {
    const fixedDate = new Date('2026-04-09T12:00:00.000Z');
    const first = generateOpaqueObjectKey('chat/orders', STORAGE_MIME_TYPE.JPEG, fixedDate);
    const second = generateOpaqueObjectKey('chat/orders', STORAGE_MIME_TYPE.JPEG, fixedDate);

    expect(first).toMatch(
      /^chat\/orders\/2026\/04\/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$/,
    );
    expect(first).not.toBe(second);
  });

  it.each(['', '/leading', 'trailing/', 'bad..prefix', 'UpperCase', 'back\\slash', 'space prefix'])(
    'should reject unsafe prefix %j',
    (prefix) => {
      expect(() => assertValidKeyPrefix(prefix)).toThrow(StorageValidationError);
    },
  );

  it.each([
    '',
    '/leading/key.jpg',
    'chat/../secret.jpg',
    'chat//double.jpg',
    'chat\\backslash.jpg',
    'Upper/Case.jpg',
    'a'.repeat(256),
  ])('should reject invalid object key %j', (key) => {
    try {
      assertValidObjectKey(key);
      throw new Error('Expected key validation failure');
    } catch (error) {
      expect(error).toBeInstanceOf(StorageValidationError);
      expect(error).toMatchObject({ code: STORAGE_ERROR_CODE.INVALID_KEY });
    }
  });

  it('should strip signed query parameters from URLs before logging', () => {
    const signed = 'https://storage.example/swiftdrop/chat/a.jpg?X-Amz-Signature=secret123';

    expect(sanitizeUrlForLog(signed)).toBe('https://storage.example/swiftdrop/chat/a.jpg');
    expect(sanitizeUrlForLog('http://localhost:9000')).toBe('http://localhost:9000');
  });
});
