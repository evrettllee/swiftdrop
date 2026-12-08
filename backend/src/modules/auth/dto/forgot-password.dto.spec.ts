import { forgotPasswordSchema } from './forgot-password.dto';

describe('forgotPasswordSchema', () => {
  it('should trim and lowercase a valid email address', () => {
    expect(forgotPasswordSchema.parse({ email: '  User@Example.COM  ' })).toEqual({
      email: 'user@example.com',
    });
  });

  it('should reject an invalid email address', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });

  it('should reject unexpected properties because it is a strict object', () => {
    expect(forgotPasswordSchema.safeParse({ email: 'user@example.com', extra: true }).success).toBe(
      false,
    );
  });
});
