import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import { confirmReauthSchema, reauthScopeSchema } from './reauth.dto';

describe('reauth DTO schemas', () => {
  it('should accept set_password and end_sessions without targetEmail and normalize change_email targetEmail', () => {
    expect(reauthScopeSchema.parse({ operation: REAUTH_OPERATION.SET_PASSWORD })).toEqual({
      operation: REAUTH_OPERATION.SET_PASSWORD,
    });
    expect(
      confirmReauthSchema.parse({ operation: REAUTH_OPERATION.END_SESSIONS, code: '000421' }),
    ).toEqual({
      operation: REAUTH_OPERATION.END_SESSIONS,
      code: '000421',
    });
    expect(
      reauthScopeSchema.parse({
        operation: REAUTH_OPERATION.CHANGE_EMAIL,
        targetEmail: '  Next@Example.COM ',
      }),
    ).toEqual({
      operation: REAUTH_OPERATION.CHANGE_EMAIL,
      targetEmail: 'next@example.com',
    });
  });

  it('should reject missing or misplaced targetEmail, invalid OTP codes, and extra fields', () => {
    expect(() => reauthScopeSchema.parse({ operation: REAUTH_OPERATION.CHANGE_EMAIL })).toThrow();
    expect(() =>
      reauthScopeSchema.parse({
        operation: REAUTH_OPERATION.SET_PASSWORD,
        targetEmail: 'a@example.com',
      }),
    ).toThrow();
    expect(() =>
      reauthScopeSchema.parse({ operation: REAUTH_OPERATION.SET_PASSWORD, extra: true }),
    ).toThrow();
    expect(() =>
      confirmReauthSchema.parse({ operation: REAUTH_OPERATION.END_SESSIONS, code: '12345' }),
    ).toThrow();
  });
});
