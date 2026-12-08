import { EMAIL_VERIFICATION_PURPOSE } from '@/common/enums/email-verification-purpose.enum';
import { REAUTH_OPERATION } from '@/common/enums/reauth-operation.enum';
import {
  computeOtpDigest,
  computeReauthOtpDigest,
  generateNumericOtp,
  generateOtpSalt,
  verifyOtpDigest,
} from './otp';

const SECRET = 'unit-test-otp-hmac-secret-at-least-32-chars';

describe('OTP utilities', () => {
  it('should generate 6-digit numeric strings and preserve leading zeros', () => {
    for (let i = 0; i < 50; i += 1) {
      expect(generateNumericOtp()).toMatch(/^\d{6}$/);
    }
    expect(generateOtpSalt()).toMatch(/^[0-9a-f]{32}$/);
  });

  it('should bind HMAC digests to secret, user, purpose, targetEmail, salt, and code', () => {
    const base = {
      userId: 42,
      purpose: EMAIL_VERIFICATION_PURPOSE.VERIFY_EMAIL,
      targetEmail: 'user@example.com',
      challengeSalt: 'a'.repeat(32),
      code: '004219',
    };

    const baseline = computeOtpDigest(SECRET, base);

    expect(baseline).toMatch(/^[0-9a-f]{64}$/);
    expect(verifyOtpDigest(baseline, baseline)).toBe(true);
    expect(verifyOtpDigest(baseline, computeOtpDigest(`${SECRET}!`, base))).toBe(false);
    expect(verifyOtpDigest(baseline, computeOtpDigest(SECRET, { ...base, userId: 43 }))).toBe(
      false,
    );
    expect(
      verifyOtpDigest(
        baseline,
        computeOtpDigest(SECRET, { ...base, purpose: EMAIL_VERIFICATION_PURPOSE.CHANGE_EMAIL }),
      ),
    ).toBe(false);
    expect(
      verifyOtpDigest(
        baseline,
        computeOtpDigest(SECRET, { ...base, targetEmail: 'other@example.com' }),
      ),
    ).toBe(false);
    expect(
      verifyOtpDigest(
        baseline,
        computeOtpDigest(SECRET, { ...base, challengeSalt: 'b'.repeat(32) }),
      ),
    ).toBe(false);
    expect(verifyOtpDigest(baseline, computeOtpDigest(SECRET, { ...base, code: '004218' }))).toBe(
      false,
    );
    expect(verifyOtpDigest(baseline, 'short')).toBe(false);
  });

  it('should bind reauth OTP digests to secret, user, sourceEmail, sessionHash, operation, targetEmail, salt, and code', () => {
    const base = {
      userId: 7,
      sourceEmail: 'old@example.com',
      sessionHash: 'c'.repeat(64),
      operation: REAUTH_OPERATION.CHANGE_EMAIL,
      targetEmail: 'new@example.com',
      challengeSalt: 'a'.repeat(32),
      code: '004219',
    };
    const baseline = computeReauthOtpDigest(SECRET, base);

    expect(verifyOtpDigest(baseline, baseline)).toBe(true);
    expect(
      verifyOtpDigest(
        baseline,
        computeReauthOtpDigest(SECRET, { ...base, sourceEmail: 'x@example.com' }),
      ),
    ).toBe(false);
    expect(
      verifyOtpDigest(
        baseline,
        computeReauthOtpDigest(SECRET, { ...base, sessionHash: 'd'.repeat(64) }),
      ),
    ).toBe(false);
    expect(
      verifyOtpDigest(
        baseline,
        computeReauthOtpDigest(SECRET, {
          ...base,
          operation: REAUTH_OPERATION.SET_PASSWORD,
          targetEmail: null,
        }),
      ),
    ).toBe(false);
    expect(
      verifyOtpDigest(
        baseline,
        computeReauthOtpDigest(SECRET, { ...base, targetEmail: 'other@example.com' }),
      ),
    ).toBe(false);
    expect(
      verifyOtpDigest(baseline, computeReauthOtpDigest(SECRET, { ...base, code: '004218' })),
    ).toBe(false);
  });
});
