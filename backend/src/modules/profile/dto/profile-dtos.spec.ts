import { updateProfileSchema } from './update-profile.dto';
import { requestEmailChangeSchema } from './email-change.dto';
import { changePasswordSchema, endOtherSessionsSchema } from './profile-security.dto';

const VALID_PASSWORD = 'NewPassword1!';

describe('Profile DTO schemas', () => {
  it('should validate and normalize allowed profile fields and reject empty or extra keys', () => {
    expect(
      updateProfileSchema.parse({ firstName: ' Анна ', phone: '+375 (29) 123-45-67' }),
    ).toEqual({ firstName: 'Анна', phone: '+375291234567' });

    expect(() => updateProfileSchema.parse({})).toThrow();
    expect(() => updateProfileSchema.parse({ firstName: 'Анна', role: 'admin' })).toThrow();
    expect(() => updateProfileSchema.parse({ email: 'other@example.com' })).toThrow();
  });

  it('should validate email-change requests strictly', () => {
    expect(
      requestEmailChangeSchema.parse({ newEmail: '  New@Example.COM ', currentPassword: 'old' }),
    ).toEqual({ newEmail: 'new@example.com', currentPassword: 'old' });

    expect(() => requestEmailChangeSchema.parse({ newEmail: 'bad' })).toThrow();
    expect(() => requestEmailChangeSchema.parse({ newEmail: 'a@b.com', userId: 2 })).toThrow();
  });

  it('should validate password-change and session-revocation schemas strictly', () => {
    expect(
      changePasswordSchema.parse({ currentPassword: 'OldPassword1!', newPassword: VALID_PASSWORD }),
    ).toEqual({ currentPassword: 'OldPassword1!', newPassword: VALID_PASSWORD });
    expect(endOtherSessionsSchema.parse({})).toEqual({});

    expect(() =>
      changePasswordSchema.parse({ currentPassword: '', newPassword: VALID_PASSWORD }),
    ).toThrow();
    expect(() =>
      changePasswordSchema.parse({ currentPassword: 'OldPassword1!', newPassword: 'weak' }),
    ).toThrow();
    expect(() => endOtherSessionsSchema.parse({ targetUserId: 9 })).toThrow();
  });
});
