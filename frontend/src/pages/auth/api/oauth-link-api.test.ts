import { expect, test } from '@playwright/test';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_PROVIDER,
  pendingOAuthLinkSchema,
} from './oauth-link-api';

test('should parse pending oauth link responses for every confirmation method', () => {
  for (const method of Object.values(OAUTH_LINK_CONFIRMATION_METHOD)) {
    const parsed = pendingOAuthLinkSchema.parse({
      provider: OAUTH_PROVIDER.GOOGLE,
      confirmationMethod: method,
      expiresAt: '2026-12-18T12:00:00.000Z',
    });
    expect(parsed.confirmationMethod).toBe(method);
    expect(parsed.expiresAt).toBeInstanceOf(Date);
  }
});
