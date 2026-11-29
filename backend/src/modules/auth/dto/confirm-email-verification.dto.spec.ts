import { confirmEmailVerificationSchema } from './confirm-email-verification.dto';

describe('confirmEmailVerificationSchema', () => {
  it('should accept a 6-digit string including leading zeros', () => {
    expect(confirmEmailVerificationSchema.parse({ code: '004912' })).toEqual({ code: '004912' });
  });

  it.each(['', '12345', '1234567', '12345a', ' 123456', '123 456', 123456, null])(
    'should reject invalid code value %j',
    (code) => {
      expect(() => confirmEmailVerificationSchema.parse({ code })).toThrow();
    },
  );

  it('should reject unexpected properties', () => {
    expect(() => confirmEmailVerificationSchema.parse({ code: '123456', extra: true })).toThrow();
  });
});
