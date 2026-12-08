import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Profile } from 'passport-google-oauth20';
import { OAUTH_PROVIDER } from '@/common/enums/oauth-provider.enum';
import { OAUTH_ERROR_MESSAGES } from '../constants/oauth.constants';
import { GoogleStrategy } from './google.strategy';

function profileWith(overrides: {
  email?: string;
  email_verified?: unknown;
  hd?: unknown;
}): Profile {
  return {
    id: 'google-123',
    provider: 'google',
    displayName: 'Иван Петров',
    name: { givenName: 'Иван', familyName: 'Петров' },
    emails: overrides.email ? [{ value: overrides.email, verified: true }] : [],
    _json: {
      email_verified: overrides.email_verified,
      hd: overrides.hd,
    },
  } as unknown as Profile;
}

describe('GoogleStrategy', () => {
  const config = { getOrThrow: () => 'test-value' } as unknown as ConfigService;
  const strategy = new GoogleStrategy(config);

  it('should trust emailVerified for @gmail.com when email_verified is true', () => {
    expect(
      strategy.validate('at', 'rt', profileWith({ email: 'User@Gmail.COM', email_verified: true })),
    ).toEqual({
      provider: OAUTH_PROVIDER.GOOGLE,
      providerUserId: 'google-123',
      email: 'user@gmail.com',
      emailVerified: true,
      firstName: 'Иван',
      lastName: 'Петров',
    });
  });

  it('should trust emailVerified when email_verified is true and matching hd claim is present', () => {
    expect(
      strategy.validate(
        'at',
        'rt',
        profileWith({ email: 'staff@acme.by', email_verified: true, hd: 'ACME.BY' }),
      ).emailVerified,
    ).toBe(true);
  });

  it('should keep emailVerified false for third-party domains without matching hd claim', () => {
    expect(
      strategy.validate('at', 'rt', profileWith({ email: 'user@yahoo.com', email_verified: true }))
        .emailVerified,
    ).toBe(false);

    expect(
      strategy.validate(
        'at',
        'rt',
        profileWith({ email: 'user@other.com', email_verified: true, hd: 'acme.by' }),
      ).emailVerified,
    ).toBe(false);

    expect(
      strategy.validate('at', 'rt', profileWith({ email: 'user@gmail.com', email_verified: false }))
        .emailVerified,
    ).toBe(false);
  });

  it('should reject when email is missing', () => {
    expect(() => strategy.validate('at', 'rt', profileWith({ email_verified: true }))).toThrow(
      new UnauthorizedException(OAUTH_ERROR_MESSAGES.EMAIL_MISSING),
    );
  });
});
