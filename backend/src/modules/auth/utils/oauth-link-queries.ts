import { eq } from 'drizzle-orm';
import { SINGLE_ROW_LIMIT } from '@/common/constants/database.constants';
import { OAUTH_PROVIDER, type OAuthProvider } from '@/common/enums/oauth-provider.enum';
import type { Database, Transaction } from '@/database/database.module';
import { oauthLinkRequests } from '@/database/schema';
import type { UserWithRole } from '@/modules/users/types/users.types';
import {
  OAUTH_LINK_CONFIRMATION_METHOD,
  OAUTH_LINK_ERROR_CODES,
  OAUTH_LINK_MAX_ATTEMPTS,
  type OAuthLinkConfirmationMethod,
} from '../constants/oauth-link.constants';
import type { OAuthProfile } from '../types/auth.types';
import {
  invalidateUserOAuthLinkRequests,
  lockOAuthLinkRequestByTokenHash,
  type OAuthLinkRequestRow,
} from './oauth-link-transactions';

export async function findPendingLinkRow(
  db: Database,
  tokenHash: string,
): Promise<OAuthLinkRequestRow | null> {
  const [row] = await db
    .select()
    .from(oauthLinkRequests)
    .where(eq(oauthLinkRequests.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT);
  return row ?? null;
}

export async function findPendingLinkSourceEmail(
  db: Database,
  tokenHash: string,
): Promise<string | null> {
  const [row] = await db
    .select({ sourceEmail: oauthLinkRequests.sourceEmail })
    .from(oauthLinkRequests)
    .where(eq(oauthLinkRequests.tokenHash, tokenHash))
    .limit(SINGLE_ROW_LIMIT);
  return row?.sourceEmail ?? null;
}

export function resolveLinkConfirmationMethod(
  user: UserWithRole,
  profile: OAuthProfile,
): OAuthLinkConfirmationMethod {
  if (user.emailVerifiedAt === null) {
    return OAUTH_LINK_CONFIRMATION_METHOD.VERIFY_EMAIL_FIRST;
  }
  if (
    profile.provider === OAUTH_PROVIDER.GOOGLE &&
    profile.emailVerified &&
    profile.email === user.email
  ) {
    return OAUTH_LINK_CONFIRMATION_METHOD.CONSENT;
  }
  return OAUTH_LINK_CONFIRMATION_METHOD.OTP;
}

export async function insertPendingOAuthLinkInTx(
  tx: Transaction,
  params: {
    tokenHash: string;
    browserBindingHash: string;
    userId: number;
    provider: OAuthProvider;
    providerUserId: string;
    sourceEmail: string;
    confirmationMethod: OAuthLinkConfirmationMethod;
    expiresAt: Date;
  },
  now = new Date(),
): Promise<void> {
  await invalidateUserOAuthLinkRequests(tx, params.userId, now);
  await tx.insert(oauthLinkRequests).values(params);
}

export async function consumePendingOAuthLinkByTokenInTx(
  tx: Transaction,
  tokenHash: string,
  browserBindingHash: string,
): Promise<void> {
  const row = await lockOAuthLinkRequestByTokenHash(tx, tokenHash);
  if (row && row.consumedAt === null && row.browserBindingHash === browserBindingHash) {
    await tx
      .update(oauthLinkRequests)
      .set({ consumedAt: new Date() })
      .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
  }
}

export async function recordFailedLinkAttemptInTx(
  tx: Transaction,
  row: OAuthLinkRequestRow,
  code: typeof OAUTH_LINK_ERROR_CODES.INVALID_OTP,
): Promise<{ ok: false; code: string; attemptsLeft: number }> {
  const nextAttempts = row.failedAttempts + 1;
  const exhausted = nextAttempts >= OAUTH_LINK_MAX_ATTEMPTS;
  await tx
    .update(oauthLinkRequests)
    .set({ failedAttempts: nextAttempts, ...(exhausted ? { consumedAt: new Date() } : {}) })
    .where(eq(oauthLinkRequests.linkRequestId, row.linkRequestId));
  return {
    ok: false,
    code: exhausted ? OAUTH_LINK_ERROR_CODES.TOO_MANY_ATTEMPTS : code,
    attemptsLeft: Math.max(0, OAUTH_LINK_MAX_ATTEMPTS - nextAttempts),
  };
}
